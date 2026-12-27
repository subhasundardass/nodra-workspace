import type { AIModelPricing } from "./types";

export function estimateAIUsageCost(
  usage: { inputTokens: number; outputTokens: number },
  pricing: AIModelPricing,
): number {
  const { inputTokens, outputTokens } = usage;
  if (
    !Number.isSafeInteger(inputTokens) || inputTokens < 0 ||
    !Number.isSafeInteger(outputTokens) || outputTokens < 0 ||
    !Number.isFinite(pricing.inputUsdPerMillionTokens) || pricing.inputUsdPerMillionTokens < 0 ||
    !Number.isFinite(pricing.outputUsdPerMillionTokens) || pricing.outputUsdPerMillionTokens < 0
  ) throw new Error("Invalid AI usage or model pricing values.");

  return Number((
    (inputTokens / 1_000_000) * pricing.inputUsdPerMillionTokens +
    (outputTokens / 1_000_000) * pricing.outputUsdPerMillionTokens
  ).toFixed(8));
}

export function selectAIModel(
  task: "routine" | "analysis" | "complex",
  models: { economical: string; advanced: string; complex: string },
): string {
  const selected = task === "routine"
    ? models.economical
    : task === "analysis"
      ? models.advanced || models.economical
      : models.complex || models.advanced || models.economical;
  if (!selected.trim()) throw new Error("No default AI model is configured.");
  return selected;
}
