import mongoose, { Schema } from "mongoose";

// Same shared-collection workaround as the other modules/ai models.
// Generic background-job row: indexing today, course-draft jobs later
// (see ai-tech-spec.md's course-builder section) reuse the same shape —
// step/attempts/lockedUntil/error exist now for jobs that don't need them
// yet so the course-builder job doesn't need its own collection later.
const DOC_TYPE = "AiJob";

const aiJobSchema = new Schema(
  {
    docType: { type: String, default: DOC_TYPE, immutable: true },
    clerkUserId: { type: String, required: true, unique: true },
    email: { type: String, required: true, unique: true },
    type: { type: String, enum: ["course-index"], required: true },
    status: {
      type: String,
      enum: ["pending", "processing", "completed", "failed"],
      default: "pending",
    },
    courseId: { type: String, required: true },
    ownerId: { type: String, required: true }, // who triggered it (for course-draft jobs; the course's own teacherId for indexing)
    step: { type: String }, // multi-step jobs (course-draft) record progress here; unused by indexing
    attempts: { type: Number, default: 0 },
    lockedUntil: { type: Date },
    error: { type: String },
  },
  { timestamps: true }
);

aiJobSchema.pre(/^find/, function (next) {
  (this as any).where({ docType: DOC_TYPE });
  next();
});
aiJobSchema.pre("countDocuments", function (next) {
  (this as any).where({ docType: DOC_TYPE });
  next();
});

const AiJob = mongoose.model("AiJobs", aiJobSchema, "users");
export default AiJob;
