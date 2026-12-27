import { PermissionError, type MethodRegistry } from "nodra";
import { AIUsageLog } from "../../../doctypes/ai-usage-log/ai-usage-log";
import { getNodra } from "../nodra-app";
import { getAIConfiguration, getAIConfigurationStatus } from "../ai/config";
import { runOpenAIResponse, testOpenAIConnection, type AITool } from "../ai/openai";
import { estimateAIUsageCost } from "../ai/usage";
import { StockService } from "../services/stock.service";
import { getAssignedFactory, isFactoryUser } from "../factory-access";

type AIUser = { roles?: string[]; defaultFactory?: string | null };
const ADMIN_ROLES = new Set(["System Manager", "Administrator"]);

function requireAdmin(user: AIUser | null): void {
  if (!user?.roles?.some((role) => ADMIN_ROLES.has(role))) {
    throw new PermissionError("AI", "read", "Only System Manager or Administrator can access AI management.");
  }
}

function requiredText(value: unknown, label: string, maxLength: number): string {
  const text = String(value ?? "").trim();
  if (!text || text.length > maxLength) throw new Error(label + " is required (maximum " + maxLength + " characters).");
  return text;
}

function buildTools(user: AIUser): AITool[] {
  return [
    {
      name: "get_lot_stock_balance",
      description: "Read the current stock balance for a Lot the signed-in employee is permitted to access.",
      parameters: {
        type: "object",
        properties: { lot: { type: "string" } },
        required: ["lot"],
        additionalProperties: false,
      },
      execute: async (args) => {
        const lot = requiredText(args.lot, "Lot", 80);
        const app = await getNodra();
        const doc = await app.orm.getDoc("Lots", lot);
        if (isFactoryUser(user)) {
          const factory = getAssignedFactory(user);
          if (!factory || String(doc.get("factory") ?? "") !== factory) {
            throw new Error("You do not have access to this Lot.");
          }
        }
        const balance = await new StockService(app.orm).getLotStockBalance(lot);
        return {
          lot,
          brand: String(doc.get("original_brand") ?? ""),
          factory: String(doc.get("factory") ?? ""),
          total_bags: balance.total_bags,
          total_quantity_kg: balance.total_quantity,
          factory_bags: balance.factory_bags,
          factory_quantity_kg: balance.factory_quantity,
          warehouse_bags: balance.warehouse_bags,
          warehouse_quantity_kg: balance.warehouse_quantity,
        };
      },
    },
    {
      name: "list_available_lots",
      description: "List confirmed Lots with positive stock in the employee's permitted scope. Optionally filter by brand.",
      parameters: {
        type: "object",
        properties: { brand: { type: ["string", "null"] } },
        required: ["brand"],
        additionalProperties: false,
      },
      execute: async (args) => {
        const app = await getNodra();
        const filters: Record<string, unknown> = { docstatus: 51 };
        if (isFactoryUser(user)) {
          const factory = getAssignedFactory(user);
          if (!factory) throw new Error("Your account has no assigned Factory.");
          filters.factory = factory;
        }
        const brand = typeof args.brand === "string" ? args.brand.trim() : "";
        if (brand) filters.original_brand = brand;
        const docs = await app.orm.getList("Lots", {
          filters,
          fields: ["name", "lot_no", "factory", "original_brand"],
          orderBy: "modified desc",
          limit: 40,
        });
        const stock = new StockService(app.orm);
        const result = [];
        for (const doc of docs) {
          const name = String(doc.get("name") ?? "");
          if (!name) continue;
          const balance = await stock.getLotStockBalance(name);
          if (balance.total_quantity <= 0) continue;
          result.push({
            lot: name,
            lot_no: doc.get("lot_no"),
            factory: doc.get("factory"),
            brand: doc.get("original_brand"),
            available_bags: balance.total_bags,
            available_quantity_kg: balance.total_quantity,
          });
        }
        return result;
      },
    },
  ];
}

export function registerAIAssistantMethods(registry: MethodRegistry): void {
  registry.register("ai.status", async (ctx) => {
    requireAdmin(ctx.user as AIUser | null);
    return getAIConfigurationStatus();
  }, { requireAuth: true });

  registry.register("ai.provider.test", async (ctx) => {
    requireAdmin(ctx.user as AIUser | null);
    const apiKey = process.env.OPENAI_API_KEY?.trim();
    if (!apiKey) throw new Error("The OpenAI API key is not configured on the server.");
    return testOpenAIConnection(apiKey);
  }, { requireAuth: true });

  registry.register("ai.usage.summary", async (ctx) => {
    requireAdmin(ctx.user as AIUser | null);
    const app = await getNodra();
    const rows = await app.orm.getList("AIUsageLog", {
      fields: ["user", "model", "input_tokens", "output_tokens", "estimated_cost_usd", "status", "created_at"],
      orderBy: "created_at desc",
      limit: 100,
    });
    const data = rows.map((row) => row.getData());
    return {
      rows: data,
      request_count: data.length,
      estimated_cost_usd: Number(data.reduce((sum, row) => sum + Number(row.estimated_cost_usd ?? 0), 0).toFixed(8)),
    };
  }, { requireAuth: true });

  registry.register("ai.assistant.ask", async (ctx) => {
    const user = (ctx.user ?? {}) as AIUser;
    const prompt = requiredText(ctx.args.message, "Message", 4000);
    const status = getAIConfigurationStatus();
    if (!status.enabled) throw new Error("AI is disabled or its server configuration is incomplete. Contact your administrator.");
    const config = getAIConfiguration();
    const apiKey = process.env.OPENAI_API_KEY?.trim();
    if (!apiKey) throw new Error("The OpenAI API key is not configured.");
    if (!ctx.session || ctx.session.subject.type !== "User") throw new Error("Authentication required.");

    const app = await getNodra();
    const userId = ctx.session.subject.id;
    const now = new Date();
    const dayStart = new Date(now); dayStart.setHours(0, 0, 0, 0);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const dailyRows = await app.asSystem(() => app.orm.getList("AIUsageLog", {
      filters: { user: userId, created_at: [">=", dayStart.toISOString()] },
      fields: ["name"],
      limit: config.limits.dailyRequestsPerUser + 1,
    }));
    if (dailyRows.length >= config.limits.dailyRequestsPerUser) throw new Error("Your daily AI request limit has been reached.");

    const monthlyRows = await app.asSystem(() => app.orm.getList("AIUsageLog", {
      filters: { created_at: [">=", monthStart.toISOString()] },
      fields: ["estimated_cost_usd"],
      limit: 10000,
    }));
    const monthSpend = monthlyRows.reduce((sum, row) => sum + Number(row.get("estimated_cost_usd") ?? 0), 0);
    if (monthSpend >= config.limits.monthlyBudgetUsd) throw new Error("The monthly AI budget has been reached.");

    const startedAt = now.toISOString();
    let completion: Awaited<ReturnType<typeof runOpenAIResponse>>;
    try {
      completion = await runOpenAIResponse({
        config,
        apiKey,
        prompt,
        tools: buildTools(user),
      });
    } catch (error) {
      const failedLog = new AIUsageLog(app.registry.get("AIUsageLog"), {
        user: userId,
        model: config.defaultModel,
        input_tokens: 0,
        output_tokens: 0,
        estimated_cost_usd: 0,
        status: "Failed",
        created_at: startedAt,
      });
      await app.asSystem(() => app.orm.insert(failedLog));
      throw error;
    }
    if (completion.inputTokens > config.limits.maxInputTokens || completion.outputTokens > config.limits.maxOutputTokens) {
      throw new Error("The AI response exceeded configured token limits.");
    }

    const cost = estimateAIUsageCost(completion, {
      inputUsdPerMillionTokens: Number(process.env.AI_INPUT_USD_PER_MILLION_TOKENS),
      outputUsdPerMillionTokens: Number(process.env.AI_OUTPUT_USD_PER_MILLION_TOKENS),
    });
    if (monthSpend + cost > config.limits.monthlyBudgetUsd) throw new Error("This request would exceed the monthly AI budget.");

    const log = new AIUsageLog(app.registry.get("AIUsageLog"), {
      user: userId,
      model: config.defaultModel,
      input_tokens: completion.inputTokens,
      output_tokens: completion.outputTokens,
      estimated_cost_usd: cost,
      status: "Success",
      created_at: startedAt,
    });
    await app.asSystem(() => app.orm.insert(log));
    return {
      answer: completion.text,
      usage: { input_tokens: completion.inputTokens, output_tokens: completion.outputTokens, estimated_cost_usd: cost },
    };
  }, { requireAuth: true });
}
