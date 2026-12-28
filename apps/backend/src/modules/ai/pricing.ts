// Per-million-token rates in USD, one entry per model id set in
// AI_TUTOR_MODEL / AI_BUILDER_MODEL. Fill these in from
// https://platform.claude.com/docs/en/about-claude/pricing before launch —
// left at 0 rather than a guessed number, so a missing rate shows up as a
// visibly wrong $0 in aiusage/admin metrics instead of a plausible-looking
// but made-up cost.
export const PRICING_USD_PER_MILLION_TOKENS: Record<string, { input: number; output: number }> = {};

export const estimateCostUsd = (model: string, inputTokens: number, outputTokens: number): number => {
  const rate = PRICING_USD_PER_MILLION_TOKENS[model];
  if (!rate) {
    console.warn(`No pricing configured for AI model "${model}" — recording $0 cost for this call.`);
    return 0;
  }
  return (inputTokens / 1_000_000) * rate.input + (outputTokens / 1_000_000) * rate.output;
};
