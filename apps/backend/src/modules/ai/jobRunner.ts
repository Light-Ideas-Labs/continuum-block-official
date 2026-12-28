import cron from "node-cron";

import { processNextCourseIndexJob } from "./indexing";

// First real use of node-cron in this app (previously installed, unused).
// Runs independently of whether the tutor itself is configured — indexing
// is plain text processing, no model calls, so passages stay current even
// before ANTHROPIC_API_KEY is set.
export const startAiJobRunner = (): void => {
  cron.schedule("* * * * *", async () => {
    try {
      // Drain the queue each tick instead of processing one job per
      // minute, so a burst of course edits doesn't fall behind.
      while (await processNextCourseIndexJob()) {
        // keep going
      }
    } catch (error) {
      console.error("AI job runner tick failed:", error);
    }
  });
};
