import type { AIModelPricing } from "./types";

/**
 * Estimate model cost in USD from provider-reported token usage.
 * Pricing is supplied by configuration; rates are not hard-coded because
 * provider prices and model identifiers can change.
 */
export function estimateAIUsageCost(
  usage: { inputTokens: number; outputTokens: number },
  pricing: AIModelPricing,
): number {
  const { inputTokens, outputTokens } = usage;

  if (
    !Number.isSafeInteger(inputTokens) ||
    inputTokens < 0 ||
    !Number.isSafeInteger(outputTokens) ||
    outputTokens < 0 ||
    !Number.isFinite(pricing.inputUsdPerMillionTokens) ||
    pricing.inputUsdPerMillionTokens < 0 ||
    !Number.isFinite(pricing.outputUsdPerMillionTokens) ||
    pricing.outputUsdPerMillionTokens < 0
  ) {
    throw new Error("Invalid AI usage or model pricing values.");
  }

  const inputCost =
    (inputTokens / 1_000_000) * pricing.inputUsdPerMillionTokens;
  const outputCost =
    (outputTokens / 1_000_000) * pricing.outputUsdPerMillionTokens;

  return Number((inputCost + outputCost).toFixed(8));
}

/**
 * Select a configured model tier. This is a deterministic policy helper;
 * actual routing should be based on validated task categories, not arbitrary
 * model-generated instructions.
 */
export function selectAIModel(
  task: "routine" | "analysis" | "complex",
  models: { economical: string; advanced: string; complex: string },
): string {
  const selected =
    task === "routine"
      ? models.economical
      : task === "analysis"
        ? models.advanced
        : models.complex;

  if (!selected.trim()) {
    throw new Error(`No AI model is configured for the ${task} task tier.`);
  }

  return selected;
}
