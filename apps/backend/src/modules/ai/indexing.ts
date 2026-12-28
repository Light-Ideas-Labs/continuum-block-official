import crypto from "crypto";

import Course from "../courses/model";
import CoursePassage from "./coursePassage.model";
import { splitIntoPassages } from "./chunker";
import { enqueueJob, claimNextJob, completeJob, failJob } from "./jobQueue";
import { randomSystemDocIdentity } from "../../utils/systemDocIdentity";

const hashPassage = (text: string): string => crypto.createHash("sha256").update(text).digest("hex");

export const enqueueCourseIndexJob = async (courseId: string, ownerId: string): Promise<void> => {
  await enqueueJob({ type: "course-index", courseId, ownerId });
};

export const deletePassagesForCourse = async (courseId: string): Promise<void> => {
  await CoursePassage.deleteMany({ courseId });
};

// Never indexes quizzes, homework, discussions or notes — only Text
// chapters. Diffs against what's already stored so an edit that only
// touches one chapter doesn't re-embed every passage in the course.
const indexCourse = async (courseId: string): Promise<void> => {
  const course = await Course.findById(courseId);

  if (!course || course.status !== "Published") {
    await deletePassagesForCourse(courseId);
    return;
  }

  const validChapterIds: string[] = [];

  for (const section of course.sections || ([] as any[])) {
    for (const chapter of section.chapters || []) {
      if (chapter.type !== "Text") continue;
      validChapterIds.push(chapter.chapterId);

      const newPassages = splitIntoPassages(chapter.content || "");
      const existing = await CoursePassage.find({ courseId, chapterId: chapter.chapterId });
      const existingByIndex = new Map(existing.map((p) => [p.passageIndex, p]));

      for (let i = 0; i < newPassages.length; i++) {
        const text = newPassages[i];
        const contentHash = hashPassage(text);
        const current = existingByIndex.get(i);

        if (current && current.contentHash === contentHash && current.chapterTitle === chapter.title) {
          continue; // unchanged — skip the write (and, later, the re-embed)
        }

        if (current) {
          current.text = text;
          current.contentHash = contentHash;
          current.chapterTitle = chapter.title;
          current.sectionId = section.sectionId;
          await current.save();
        } else {
          await CoursePassage.create({
            courseId,
            sectionId: section.sectionId,
            chapterId: chapter.chapterId,
            chapterTitle: chapter.title,
            passageIndex: i,
            text,
            contentHash,
            ...randomSystemDocIdentity("course_passage"),
          });
        }
      }

      // Chapter shrank — drop whatever passages no longer have a slot.
      const staleIndexes = [...existingByIndex.keys()].filter((idx) => idx >= newPassages.length);
      if (staleIndexes.length) {
        await CoursePassage.deleteMany({ courseId, chapterId: chapter.chapterId, passageIndex: { $in: staleIndexes } });
      }
    }
  }

  // Chapters removed or changed type away from Text since the last index.
  await CoursePassage.deleteMany({ courseId, chapterId: { $nin: validChapterIds } });
};

export const processNextCourseIndexJob = async (): Promise<boolean> => {
  const job = await claimNextJob("course-index");
  if (!job) return false;

  try {
    await indexCourse(job.courseId);
    await completeJob(job._id.toString());
  } catch (error) {
    console.error(`Course index job for ${job.courseId} failed:`, error);
    await failJob(job._id.toString(), error instanceof Error ? error.message : String(error), job.attempts);
  }
  return true;
};
