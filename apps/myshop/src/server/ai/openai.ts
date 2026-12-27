import type { AIConfiguration } from "./types";

export type AITool = {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  execute: (args: Record<string, unknown>) => Promise<unknown>;
};

type ProviderResponse = {
  id?: string;
  output_text?: string;
  output?: Array<{ type?: string; name?: string; call_id?: string; arguments?: string }>;
  usage?: { input_tokens?: number; output_tokens?: number };
  error?: { message?: string };
};

async function send(apiKey: string, body: Record<string, unknown>): Promise<ProviderResponse> {
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(45000),
  });
  const payload = await response.json() as ProviderResponse;
  if (!response.ok) throw new Error(payload.error?.message || "OpenAI request failed.");
  return payload;
}

export async function runOpenAIResponse(input: {
  config: AIConfiguration;
  apiKey: string;
  prompt: string;
  tools: AITool[];
}) {
  const definitions = input.tools.map((tool) => ({
    type: "function",
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters,
    strict: true,
  }));
  const system = "You are the read-only assistant for MJB Tea ERP. Use approved ERP tools for business facts. Never invent records, figures, dates, stock balances or permissions. If data is unavailable, say so. You cannot create, edit, submit, cancel, delete, transfer or post ERP records. Explain units and scope.";
  let response = await send(input.apiKey, {
    model: input.config.defaultModel,
    input: [{ role: "system", content: system }, { role: "user", content: input.prompt }],
    tools: definitions,
    tool_choice: "auto",
    max_output_tokens: input.config.limits.maxOutputTokens,
  });
  let inputTokens = Number(response.usage?.input_tokens || 0);
  let outputTokens = Number(response.usage?.output_tokens || 0);

  for (let round = 0; round < 4; round++) {
    const calls = (response.output || []).filter((item) => item.type === "function_call");
    if (!calls.length) return {
      text: response.output_text?.trim() || "I couldn't produce an answer.",
      inputTokens,
      outputTokens,
    };

    const outputs = [];
    for (const call of calls) {
      const tool = input.tools.find((candidate) => candidate.name === call.name);
      if (!tool || !call.call_id) continue;
      let result: unknown;
      try {
        const args = JSON.parse(call.arguments || "{}") as Record<string, unknown>;
        result = await tool.execute(args);
      } catch (error) {
        result = { error: error instanceof Error ? error.message : "Tool execution failed." };
      }
      outputs.push({ type: "function_call_output", call_id: call.call_id, output: JSON.stringify(result) });
    }
    response = await send(input.apiKey, {
      model: input.config.defaultModel,
      previous_response_id: response.id,
      input: outputs,
      tools: definitions,
      tool_choice: "auto",
      max_output_tokens: input.config.limits.maxOutputTokens,
    });
    inputTokens += Number(response.usage?.input_tokens || 0);
    outputTokens += Number(response.usage?.output_tokens || 0);
  }
  return {
    text: response.output_text?.trim() || "Please narrow your question; the assistant reached its lookup limit.",
    inputTokens,
    outputTokens,
  };
}

export async function testOpenAIConnection(apiKey: string): Promise<{ ok: boolean; modelCount: number }> {
  const response = await fetch("https://api.openai.com/v1/models", {
    method: "GET",
    headers: { Authorization: "Bearer " + apiKey },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    throw new Error("OpenAI connectivity test failed. Check the server API key and provider account.");
  }
  const payload = await response.json() as { data?: unknown[] };
  return { ok: true, modelCount: Array.isArray(payload.data) ? payload.data.length : 0 };
}
