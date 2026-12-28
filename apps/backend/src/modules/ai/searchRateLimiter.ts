import { env } from "../../config/envConfig";

// Atlas's free-tier automated-embedding cap is cluster-wide, not per-user —
// every passage indexed and every tutor question sent through $vectorSearch
// draws from the same 3-per-minute budget. This is a single-process sliding
// window (fine for one Render instance; would need a shared store like
// Redis if this app ever runs multiple backend instances at once).
const callTimestamps: number[] = [];

export class SearchRateLimitedError extends Error {
  constructor() {
    super("AI search is at its per-minute limit — try again shortly.");
    this.name = "SearchRateLimitedError";
  }
}

export const assertSearchQuotaAvailable = (): void => {
  const now = Date.now();
  const windowStart = now - 60_000;
  while (callTimestamps.length && callTimestamps[0] < windowStart) {
    callTimestamps.shift();
  }
  if (callTimestamps.length >= env.AI_SEARCH_QUERIES_PER_MINUTE) {
    throw new SearchRateLimitedError();
  }
  callTimestamps.push(now);
};
