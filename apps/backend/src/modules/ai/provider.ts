import Anthropic from "@anthropic-ai/sdk";

import { env } from "../../config/envConfig";
import { checkAiBudget, recordAiUsage } from "./usage";

export class AiNotConfiguredError extends Error {
  constructor() {
    super("AI features are not configured (ANTHROPIC_API_KEY/model env vars missing).");
    this.name = "AiNotConfiguredError";
  }
}

export class AiBudgetExceededError extends Error {
  constructor(spentUsd: number, budgetUsd: number) {
    super(`AI monthly budget exceeded: $${spentUsd.toFixed(2)} spent of $${budgetUsd.toFixed(2)}.`);
    this.name = "AiBudgetExceededError";
  }
}

type AiFeature = "tutor" | "course-builder";

const MODEL_BY_FEATURE: Record<AiFeature, string | undefined> = {
  tutor: env.AI_TUTOR_MODEL,
  "course-builder": env.AI_BUILDER_MODEL,
};

export const isAiConfigured = (feature: AiFeature): boolean =>
  Boolean(env.ANTHROPIC_API_KEY && MODEL_BY_FEATURE[feature]);

let client: Anthropic | undefined;
const getClient = (): Anthropic => {
  if (!client) client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  return client;
};

export type AiMessage = { role: "user" | "assistant"; content: string };

export type AiCallResult = {
  text: string;
  inputTokens: number;
  outputTokens: number;
};

// The only place in the codebase that calls a model. Every caller — tutor
// today, course builder later — goes through here so the budget switch and
// usage recording apply no matter which feature is asking.
export const callClaude = async (args: {
  feature: AiFeature;
  userId: string;
  system: string;
  messages: AiMessage[];
  maxTokens: number;
}): Promise<AiCallResult> => {
  const { feature, userId, system, messages, maxTokens } = args;

  if (!isAiConfigured(feature)) {
    throw new AiNotConfiguredError();
  }

  const budget = await checkAiBudget();
  if (budget.status === "exceeded") {
    throw new AiBudgetExceededError(budget.spentUsd, budget.budgetUsd);
  }
  if (budget.status === "warn") {
    // No email wiring yet (nodemailer is installed but unused elsewhere in
    // this app too) — this is the visible stand-in until that's built.
    console.warn(
      `AI monthly budget at ${(budget.percentUsed * 100).toFixed(0)}%: $${budget.spentUsd.toFixed(2)} of $${budget.budgetUsd.toFixed(2)}.`
    );
  }

  const model = MODEL_BY_FEATURE[feature] as string;
  const response = await getClient().messages.create({
    model,
    max_tokens: maxTokens,
    system,
    messages: messages.map((m) => ({ role: m.role, content: m.content })),
  });

  const text = response.content
    .filter((block): block is Anthropic.TextBlock => block.type === "text")
    .map((block) => block.text)
    .join("");

  const inputTokens = response.usage.input_tokens;
  const outputTokens = response.usage.output_tokens;

  await recordAiUsage({ userId, feature, model, inputTokens, outputTokens });

  return { text, inputTokens, outputTokens };
};
