import type { AIConfiguration, AIProvider } from "./types";

function readPositiveNumber(
  value: string | undefined,
  fallback: number,
): number {
  if (!value) return fallback;

  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function readBoolean(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === "true";
}

/**
 * Read server-only AI settings.
 *
 * Provider credentials are intentionally not returned from this module and
 * must never be exposed to browser code.
 */
export function getAIConfiguration(): AIConfiguration {
  const providerValue = process.env.AI_PROVIDER?.trim().toLowerCase();
  const provider: AIProvider =
    providerValue === "openai" ? "openai" : "disabled";

  return {
    enabled: readBoolean(process.env.AI_ENABLED) && provider === "openai",
    provider,
    defaultModel: process.env.AI_DEFAULT_MODEL?.trim() || "",
    advancedModel: process.env.AI_ADVANCED_MODEL?.trim() || "",
    complexModel: process.env.AI_COMPLEX_MODEL?.trim() || "",
    limits: {
      monthlyBudgetUsd: readPositiveNumber(
        process.env.AI_MONTHLY_BUDGET_USD,
        25,
      ),
      dailyRequestsPerUser: readPositiveNumber(
        process.env.AI_DAILY_REQUESTS_PER_USER,
        20,
      ),
      maxInputTokens: readPositiveNumber(
        process.env.AI_MAX_INPUT_TOKENS,
        12000,
      ),
      maxOutputTokens: readPositiveNumber(
        process.env.AI_MAX_OUTPUT_TOKENS,
        2000,
      ),
    },
  };
}

/** Safe status for server-side diagnostics; never includes API credentials. */
export function getAIConfigurationStatus() {
  const config = getAIConfiguration();

  return {
    enabled: config.enabled,
    provider: config.provider,
    modelsConfigured: Boolean(
      config.defaultModel && config.advancedModel && config.complexModel,
    ),
    limits: config.limits,
    apiKeyConfigured: Boolean(process.env.OPENAI_API_KEY?.trim()),
  };
}
