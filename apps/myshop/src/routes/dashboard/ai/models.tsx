import { createFileRoute } from "@tanstack/react-router";
import * as React from "react";
import { callMethod } from "@/lib/call-method";
import PageContainer from "@/components/layout/page-container";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type Status = {
  enabled: boolean;
  provider: string;
  models: { default: string; advanced: string; complex: string };
  defaultModelConfigured: boolean;
  advancedModelConfigured: boolean;
  complexModelConfigured: boolean;
  apiKeyConfigured: boolean;
  pricingConfigured: boolean;
  pricingMetadataConfigured: boolean;
  pricingSource: string;
  pricingEffectiveDate: string;
  configurationError: string | null;
  limits: { monthlyBudgetUsd: number; dailyRequestsPerUser: number; maxInputTokens: number; maxOutputTokens: number } | null;
};

export const Route = createFileRoute("/dashboard/ai/models")({
  loader: () => callMethod<Status>("ai.status"),
  component: ModelsPage,
});

function ModelsPage() {
  const initial = Route.useLoaderData();
  const [status, setStatus] = React.useState(initial);
  const [loading, setLoading] = React.useState(false);
  const [testing, setTesting] = React.useState(false);
  const [connectionResult, setConnectionResult] = React.useState("");
  async function testConnection() {
    setTesting(true);
    setConnectionResult("");
    try {
      const result = await callMethod<{ ok: boolean; modelCount: number }>("ai.provider.test");
      setConnectionResult("Connected successfully. " + result.modelCount + " models are available to this API key.");
    } catch (error) {
      setConnectionResult(error instanceof Error ? error.message : "Connection test failed.");
    } finally {
      setTesting(false);
    }
  }
  async function refresh() {
    setLoading(true);
    try { setStatus(await callMethod<Status>("ai.status")); }
    finally { setLoading(false); }
  }
  const checks = [
    ["OpenAI API key", status.apiKeyConfigured],
    ["Default model", status.defaultModelConfigured],
    ["Advanced model (optional)", status.advancedModelConfigured],
    ["Complex model (optional)", status.complexModelConfigured],
    ["Token pricing", status.pricingConfigured],
    ["Pricing source and effective date", status.pricingMetadataConfigured],
  ] as const;
  return (
    <PageContainer pageTitle="AI Model Manager" pageDescription="Server-side provider configuration and usage safeguards.">
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="flex items-center justify-between text-base">Provider status <Badge variant={status.enabled ? "default" : "secondary"}>{status.enabled ? "Enabled" : "Disabled"}</Badge></CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">Provider</span><span>{status.provider}</span></div>
            <div className="space-y-1 border-t pt-3">
              <p className="text-muted-foreground">Default model: <span className="text-foreground">{status.models.default || "Not set"}</span></p>
              <p className="text-muted-foreground">Advanced model: <span className="text-foreground">{status.models.advanced || "Not set"}</span></p>
              <p className="text-muted-foreground">Complex model: <span className="text-foreground">{status.models.complex || "Not set"}</span></p>
            </div>
            {checks.map(([label, ready]) => <div key={label} className="flex justify-between gap-3"><span className="text-muted-foreground">{label}</span><span>{ready ? "Configured" : "Not configured"}</span></div>)}
            <div className="space-y-1 border-t pt-3">
              <p className="text-muted-foreground">Pricing source: <span className="text-foreground break-all">{status.pricingSource || "Not set"}</span></p>
              <p className="text-muted-foreground">Pricing effective date: <span className="text-foreground">{status.pricingEffectiveDate || "Not set"}</span></p>
            </div>
            {status.configurationError && <p className="text-destructive">{status.configurationError}</p>}
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={refresh} disabled={loading}>{loading ? "Refreshing…" : "Refresh status"}</Button>
              <Button variant="outline" size="sm" onClick={testConnection} disabled={testing || !status.apiKeyConfigured}>{testing ? "Testing…" : "Test OpenAI connection"}</Button>
            </div>
            {connectionResult && <p role="status" className="text-muted-foreground">{connectionResult}</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Usage safeguards</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {status.limits ? <>
              <p>Monthly budget: ${status.limits.monthlyBudgetUsd.toFixed(2)} USD</p>
              <p>Daily requests per employee: {status.limits.dailyRequestsPerUser}</p>
              <p>Maximum input tokens: {status.limits.maxInputTokens.toLocaleString()}</p>
              <p>Maximum output tokens: {status.limits.maxOutputTokens.toLocaleString()}</p>
            </> : <p className="text-muted-foreground">Limits are unavailable until the server configuration is valid.</p>}
            <p className="pt-2 text-muted-foreground">Credentials and model IDs are read from server environment variables. This page never displays or accepts API secrets. Change settings in the server environment and restart the application.</p>
          </CardContent>
        </Card>
      </div>
    </PageContainer>
  );
}
