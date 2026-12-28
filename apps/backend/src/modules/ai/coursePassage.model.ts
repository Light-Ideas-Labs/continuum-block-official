import mongoose, { Schema } from "mongoose";

// Same shared-collection workaround as the other modules/ai and
// modules/admin models — see rolePermission.model.ts for why. One row per
// ~300-500 word chunk of a Text chapter; passageIndex is the chunk's
// position within its chapter, so a reindex can tell which passages are
// unchanged (same contentHash), edited (same passageIndex, new hash), or
// gone (chapter shrank past that passageIndex).
const DOC_TYPE = "CoursePassage";

const coursePassageSchema = new Schema(
  {
    docType: { type: String, default: DOC_TYPE, immutable: true },
    clerkUserId: { type: String, required: true, unique: true },
    email: { type: String, required: true, unique: true },
    courseId: { type: String, required: true },
    sectionId: { type: String, required: true },
    chapterId: { type: String, required: true },
    chapterTitle: { type: String, required: true },
    passageIndex: { type: Number, required: true },
    text: { type: String, required: true },
    contentHash: { type: String, required: true },
    sourceType: { type: String, enum: ["text"], default: "text" },
  },
  { timestamps: true }
);

coursePassageSchema.pre(/^find/, function (next) {
  (this as any).where({ docType: DOC_TYPE });
  next();
});
coursePassageSchema.pre("countDocuments", function (next) {
  (this as any).where({ docType: DOC_TYPE });
  next();
});

const CoursePassage = mongoose.model("CoursePassages", coursePassageSchema, "users");
export default CoursePassage;
