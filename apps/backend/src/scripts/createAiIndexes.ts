// autoIndex is off (config/mongodb.config.ts), so nothing here gets built
// automatically. Run once after deploying the passages/jobs/usage models,
// and again any time their query shapes change.
//
// All three indexes live on the `users` collection — CoursePassage, AiJob
// and AiUsage are all stored there via the shared-collection workaround
// (see rolePermission.model.ts), so each index is scoped with a
// partialFilterExpression on docType rather than applying collection-wide.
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

  await mongoose.disconnect();
  console.log("Done.");
}

if (require.main === module) {
  main().catch((error) => {
    console.error("Index creation failed:", error);
    process.exit(1);
  });
}
