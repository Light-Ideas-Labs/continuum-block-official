// autoIndex is off (config/mongodb.config.ts), so nothing here gets built
// automatically. Run once after deploying the passages/jobs/usage/
// conversation models, and again any time their query shapes change.
//
// Every index here lives on the `users` collection — CoursePassage, AiJob,
// AiUsage and AiConversation are all stored there via the shared-collection
// workaround (see rolePermission.model.ts), so each regular index is scoped
// with a partialFilterExpression on docType rather than applying
// collection-wide. The one exception is the TTL index, which is safe to
// apply collection-wide (see its own comment below).
import * as dotenv from "dotenv";
dotenv.config();

import mongoose from "mongoose";

async function main(): Promise<void> {
  const uri = process.env.PRO_MONGO_URI;
  if (!uri) {
    throw new Error("PRO_MONGO_URI must be set to run this script.");
  }

  await mongoose.connect(uri);
  console.log("Connected to MongoDB");

  const users = mongoose.connection.collection("users");

  await users.createIndex(
    { courseId: 1, chapterId: 1, passageIndex: 1 },
    { name: "ai_course_passage_lookup", partialFilterExpression: { docType: "CoursePassage" }, unique: true }
  );
  console.log("  Created ai_course_passage_lookup");

  await users.createIndex(
    { type: 1, status: 1, createdAt: 1 },
    { name: "ai_job_queue", partialFilterExpression: { docType: "AiJob" } }
  );
  console.log("  Created ai_job_queue");

  await users.createIndex(
    { type: 1, courseId: 1, status: 1 },
    { name: "ai_job_dedupe", partialFilterExpression: { docType: "AiJob" } }
  );
  console.log("  Created ai_job_dedupe");

  await users.createIndex(
    { date: 1 },
    { name: "ai_usage_by_date", partialFilterExpression: { docType: "AiUsage" } }
  );
  console.log("  Created ai_usage_by_date");

  await users.createIndex(
    { userId: 1, courseId: 1, updatedAt: -1 },
    { name: "ai_conversation_by_user_course", partialFilterExpression: { docType: "AiConversation" } }
  );
  console.log("  Created ai_conversation_by_user_course");

  await users.createIndex(
    { "messages._id": 1 },
    { name: "ai_conversation_message_lookup", partialFilterExpression: { docType: "AiConversation" } }
  );
  console.log("  Created ai_conversation_message_lookup");

  // TTL: Mongo deletes a document once its expiresAt has passed. Safe to
  // apply collection-wide (expireAfterSeconds: 0 means "at the stored time,
  // not N seconds after") because expiresAt as a field name is unique to
  // AiConversation — no User/RolePermission/etc document has it.
  await users.createIndex({ expiresAt: 1 }, { name: "ai_conversation_ttl", expireAfterSeconds: 0 });
  console.log("  Created ai_conversation_ttl");

  // Atlas Vector Search index with automated embedding — mirrors
  // ai-tech-spec.md's config, adapted with a docType filter on top of its
  // courseId one, since this collection also holds Users/RolePermissions/etc
  // that have neither field (harmless to the index, but explicit is safer
  // than relying on them simply not matching).
  await users.createSearchIndex({
    name: "course_passage_vector_index",
    type: "vectorSearch",
    definition: {
      fields: [
        { type: "autoEmbed", modality: "text", path: "text", model: "voyage-4" },
        { type: "filter", path: "courseId" },
        { type: "filter", path: "docType" },
      ],
    },
  });
  console.log("  Created course_passage_vector_index (Atlas builds this asynchronously — check Atlas UI for status)");

  await mongoose.disconnect();
  console.log("Done.");
}

if (require.main === module) {
  main().catch((error) => {
    console.error("Index creation failed:", error);
    process.exit(1);
  });
}
