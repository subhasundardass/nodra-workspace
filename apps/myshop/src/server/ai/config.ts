import type { AIConfiguration, AIProvider } from "./types";

function readPositiveNumber(value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim() === "") return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error("AI configuration contains an invalid positive number.");
  }
  return parsed;
}

function readBoolean(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === "true";
}

/** Server-only configuration. API credentials are never returned. */
export function getAIConfiguration(): AIConfiguration {
  const providerValue = process.env.AI_PROVIDER?.trim().toLowerCase();
  const provider: AIProvider = providerValue === "openai" ? "openai" : "disabled";
  return {
    enabled: readBoolean(process.env.AI_ENABLED) && provider === "openai",
    provider,
    defaultModel: process.env.AI_DEFAULT_MODEL?.trim() || "",
    advancedModel: process.env.AI_ADVANCED_MODEL?.trim() || "",
    complexModel: process.env.AI_COMPLEX_MODEL?.trim() || "",
    limits: {
      monthlyBudgetUsd: readPositiveNumber(process.env.AI_MONTHLY_BUDGET_USD, 25),
      dailyRequestsPerUser: readPositiveNumber(process.env.AI_DAILY_REQUESTS_PER_USER, 20),
      maxInputTokens: readPositiveNumber(process.env.AI_MAX_INPUT_TOKENS, 12000),
      maxOutputTokens: readPositiveNumber(process.env.AI_MAX_OUTPUT_TOKENS, 2000),
    },
  };
}

/** Safe diagnostics for the administrator UI. Never includes the API key. */
export function getAIConfigurationStatus() {
  let config: AIConfiguration | null = null;
  let configurationError: string | null = null;
  try {
    config = getAIConfiguration();
  } catch (error) {
    configurationError = error instanceof Error ? error.message : "Invalid AI configuration.";
  }
  const apiKeyConfigured = Boolean(process.env.OPENAI_API_KEY?.trim());
  const pricingConfigured =
    Number.isFinite(Number(process.env.AI_INPUT_USD_PER_MILLION_TOKENS)) &&
    Number(process.env.AI_INPUT_USD_PER_MILLION_TOKENS) > 0 &&
    Number.isFinite(Number(process.env.AI_OUTPUT_USD_PER_MILLION_TOKENS)) &&
    Number(process.env.AI_OUTPUT_USD_PER_MILLION_TOKENS) > 0;
  const defaultModelConfigured = Boolean(config?.defaultModel);
  return {
    enabled: Boolean(config?.enabled && apiKeyConfigured && pricingConfigured && defaultModelConfigured && !configurationError),
    provider: config?.provider ?? "disabled",
    models: {
      default: config?.defaultModel ?? "",
      advanced: config?.advancedModel ?? "",
      complex: config?.complexModel ?? "",
    },
    defaultModelConfigured,
    advancedModelConfigured: Boolean(config?.advancedModel),
    complexModelConfigured: Boolean(config?.complexModel),
    apiKeyConfigured,
    pricingConfigured,
    configurationError,
    limits: config?.limits ?? null,
  };
}
