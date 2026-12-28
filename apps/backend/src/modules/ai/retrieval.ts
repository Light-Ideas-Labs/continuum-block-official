import mongoose from "mongoose";

import { env } from "../../config/envConfig";
import { assertSearchQuotaAvailable } from "./searchRateLimiter";

// Index name must match whatever scripts/createAiIndexes.ts (or the Atlas
// UI, if that's run manually instead) names the vector search index.
const VECTOR_INDEX_NAME = "course_passage_vector_index";

export type PassageMatch = {
  passageId: string;
  courseId: string;
  sectionId: string;
  chapterId: string;
  chapterTitle: string;
  text: string;
  score: number;
};

// Only the query side draws from the cluster's 3/minute automated-embedding
// budget through application code — indexing (coursePassage writes) is
// embedded by Atlas asynchronously in the background and isn't something
// this app calls directly, so it isn't rate-limited here.
export const searchPassages = async (
  courseId: string,
  queryText: string,
  limit = 6
): Promise<PassageMatch[]> => {
  assertSearchQuotaAvailable();

  const users = mongoose.connection.collection("users");

  const results = await users
    .aggregate([
      {
        $vectorSearch: {
          index: VECTOR_INDEX_NAME,
          path: "text",
          query: queryText,
          filter: { docType: "CoursePassage", courseId },
          numCandidates: Math.max(limit * 10, 60),
          limit,
        },
      },
      {
        $project: {
          _id: 0,
          passageId: { $toString: "$_id" },
          courseId: 1,
          sectionId: 1,
          chapterId: 1,
          chapterTitle: 1,
          text: 1,
          score: { $meta: "vectorSearchScore" },
        },
      },
    ])
    .toArray();

  return results as PassageMatch[];
};

export const isWeakMatch = (matches: PassageMatch[]): boolean =>
  matches.length === 0 || matches[0].score < env.AI_WEAK_MATCH_THRESHOLD;
