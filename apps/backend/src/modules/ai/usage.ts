import AiUsage from "./aiUsage.model";
import { randomSystemDocIdentity } from "../../utils/systemDocIdentity";
import { estimateCostUsd } from "./pricing";
import { env } from "../../config/envConfig";

type AiFeature = "tutor" | "course-builder";

// Fire-and-forget, same as recordAuditLog: a usage-logging failure should
// never block the answer the learner is waiting on.
export const recordAiUsage = async (entry: {
  userId: string;
  feature: AiFeature;
  model: string;
  inputTokens: number;
  outputTokens: number;
}): Promise<void> => {
  try {
    await AiUsage.create({
      ...entry,
      date: new Date(),
      costUsd: estimateCostUsd(entry.model, entry.inputTokens, entry.outputTokens),
      ...randomSystemDocIdentity("ai_usage"),
    });
  } catch (error) {
    console.error("Failed to write AI usage entry:", error);
  }
};

const startOfCurrentMonthUtc = (): Date => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
};

export const getMonthlySpendUsd = async (): Promise<number> => {
  const [result] = await AiUsage.aggregate([
    { $match: { date: { $gte: startOfCurrentMonthUtc() } } },
    { $group: { _id: null, total: { $sum: "$costUsd" } } },
  ]);
  return result?.total ?? 0;
};

export type AiBudgetStatus = {
  spentUsd: number;
  budgetUsd: number;
  percentUsed: number;
  status: "ok" | "warn" | "exceeded";
};

// Mirrors the spec: warn at 80% (so whoever's watching can act before it
// matters), hard-stop new calls at 100% so courses keep working without AI.
export const checkAiBudget = async (): Promise<AiBudgetStatus> => {
  const budgetUsd = env.AI_MONTHLY_BUDGET_USD;
  const spentUsd = await getMonthlySpendUsd();
  const percentUsed = budgetUsd > 0 ? spentUsd / budgetUsd : 0;

  const status: AiBudgetStatus["status"] =
    percentUsed >= 1 ? "exceeded" : percentUsed >= 0.8 ? "warn" : "ok";

  return { spentUsd, budgetUsd, percentUsed, status };
};
