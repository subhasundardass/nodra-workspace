/**
 * Application-level AI types.
 *
 * AI integrations belong to MJB Tea ERP, not the Nodra framework.
 */

export type AIProvider = "openai" | "disabled";

export interface AIModelPricing {
  /** USD per one million input tokens. */
  inputUsdPerMillionTokens: number;
  /** USD per one million output tokens. */
  outputUsdPerMillionTokens: number;
}

export interface AIModelDefinition {
  id: string;
  provider: AIProvider;
  label: string;
  purpose: "economical" | "advanced" | "complex";
  enabled: boolean;
  pricing?: AIModelPricing;
}

export interface AIUsageRecord {
  userId: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  createdAt: string;
}

export interface AIUsageLimits {
  monthlyBudgetUsd: number;
  dailyRequestsPerUser: number;
  maxInputTokens: number;
  maxOutputTokens: number;
}

export interface AIConfiguration {
  enabled: boolean;
  provider: AIProvider;
  defaultModel: string;
  advancedModel: string;
  complexModel: string;
  limits: AIUsageLimits;
}
