import mongoose, { Schema } from "mongoose";

// Same shared-collection workaround as the other modules/ai models.
// One document per learner+course tutor conversation. expiresAt is set to
// 90 days out at creation and paired with a TTL index (createAiIndexes.ts)
// so old chats clean themselves up, per the spec's privacy section.
const DOC_TYPE = "AiConversation";

const aiMessageSchema = new Schema({
  role: { type: String, enum: ["user", "assistant"], required: true },
  content: { type: String, required: true },
  // CoursePassage ids the assistant actually cited, already filtered down
  // to ones it was really given (see tutor.controller.ts) — empty for the
  // "not covered" canned reply and always empty for user messages.
  passageIds: { type: [String], default: [] },
  rating: { type: String, enum: ["up", "down"], default: null },
  createdAt: { type: Date, default: Date.now },
});

const aiConversationSchema = new Schema(
  {
    docType: { type: String, default: DOC_TYPE, immutable: true },
    clerkUserId: { type: String, required: true, unique: true },
    email: { type: String, required: true, unique: true },
    userId: { type: String, required: true },
    courseId: { type: String, required: true },
    messages: { type: [aiMessageSchema], default: [] },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

aiConversationSchema.pre(/^find/, function (next) {
  (this as any).where({ docType: DOC_TYPE });
  next();
});
aiConversationSchema.pre("countDocuments", function (next) {
  (this as any).where({ docType: DOC_TYPE });
  next();
});

const AiConversation = mongoose.model("AiConversations", aiConversationSchema, "users");
export default AiConversation;
