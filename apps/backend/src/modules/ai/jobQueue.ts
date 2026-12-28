import AiJob from "./aiJob.model";
import { randomSystemDocIdentity } from "../../utils/systemDocIdentity";

type AiJobType = "course-index";
const MAX_ATTEMPTS = 3;
const LOCK_DURATION_MS = 5 * 60 * 1000;

// One pending/processing job per (type, courseId) at a time — editing a
// course five times in a minute should reindex it once, not queue five
// redundant jobs.
export const enqueueJob = async (args: {
  type: AiJobType;
  courseId: string;
  ownerId: string;
}): Promise<void> => {
  const existing = await AiJob.findOne({
    type: args.type,
    courseId: args.courseId,
    status: { $in: ["pending", "processing"] },
  });
  if (existing) return;

  await AiJob.create({
    ...args,
    status: "pending",
    attempts: 0,
    ...randomSystemDocIdentity("ai_job"),
  });
};

// Atomic claim: also recovers jobs stuck "processing" past their lock (a
// crashed/restarted worker), so a dead process can't permanently strand a
// job in that state.
export const claimNextJob = async (type: AiJobType) => {
  return AiJob.findOneAndUpdate(
    {
      type,
      $or: [{ status: "pending" }, { status: "processing", lockedUntil: { $lt: new Date() } }],
    },
    {
      status: "processing",
      lockedUntil: new Date(Date.now() + LOCK_DURATION_MS),
      $inc: { attempts: 1 },
    },
    { sort: { createdAt: 1 }, new: true }
  );
};

export const completeJob = async (jobId: string): Promise<void> => {
  await AiJob.findByIdAndUpdate(jobId, { status: "completed", error: undefined });
};

export const failJob = async (jobId: string, error: string, attempts: number): Promise<void> => {
  const status = attempts >= MAX_ATTEMPTS ? "failed" : "pending";
  await AiJob.findByIdAndUpdate(jobId, { status, error });
};
