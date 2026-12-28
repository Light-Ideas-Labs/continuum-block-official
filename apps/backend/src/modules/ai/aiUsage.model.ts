import mongoose, { Schema } from "mongoose";

// Same shared-collection workaround as rolePermission.model.ts and
// auditLog.model.ts (see rolePermission.model.ts for why) — the Atlas
// cluster is at its 500-collection cap, so this physically lives inside
// the `users` collection via the docType discriminator below.
// clerkUserId/email are required with no default (every write must set
// them explicitly via utils/systemDocIdentity.ts) because that collection
// has unique indexes on both fields.
const DOC_TYPE = "AiUsage";

const aiUsageSchema = new Schema(
  {
    docType: { type: String, default: DOC_TYPE, immutable: true },
    clerkUserId: { type: String, required: true, unique: true },
    email: { type: String, required: true, unique: true },
    userId: { type: String, required: true }, // the learner/instructor who triggered the call
    date: { type: Date, required: true },
    feature: { type: String, enum: ["tutor", "course-builder"], required: true },
    model: { type: String, required: true },
    inputTokens: { type: Number, required: true },
    outputTokens: { type: Number, required: true },
    costUsd: { type: Number, required: true },
  },
  { timestamps: true }
);

aiUsageSchema.pre(/^find/, function (next) {
  (this as any).where({ docType: DOC_TYPE });
  next();
});
aiUsageSchema.pre("countDocuments", function (next) {
  (this as any).where({ docType: DOC_TYPE });
  next();
});
aiUsageSchema.pre("aggregate", function (next) {
  (this as any).pipeline().unshift({ $match: { docType: DOC_TYPE } });
  next();
});

const AiUsage = mongoose.model("AiUsages", aiUsageSchema, "users");
export default AiUsage;
