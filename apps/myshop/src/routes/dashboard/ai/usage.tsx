import { createFileRoute } from "@tanstack/react-router";
import { callMethod } from "@/lib/call-method";
import PageContainer from "@/components/layout/page-container";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Usage = { rows: Array<Record<string, unknown>>; request_count: number; estimated_cost_usd: number };
export const Route = createFileRoute("/dashboard/ai/usage")({
  loader: () => callMethod<Usage>("ai.usage.summary"),
  component: UsagePage,
});
function UsagePage() {
  const usage = Route.useLoaderData();
  return (
    <PageContainer pageTitle="AI Usage" pageDescription="Latest recorded requests and estimated provider costs.">
      <Card>
        <CardHeader><CardTitle className="text-base">Latest 100 requests</CardTitle></CardHeader>
        <CardContent>
          <div className="mb-4 flex gap-6 text-sm"><span>Requests: <strong>{usage.request_count}</strong></span><span>Recorded cost: <strong>${usage.estimated_cost_usd.toFixed(8)} USD</strong></span></div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader><TableRow><TableHead>Created</TableHead><TableHead>User</TableHead><TableHead>Model</TableHead><TableHead>Input</TableHead><TableHead>Output</TableHead><TableHead>Cost USD</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
              <TableBody>{usage.rows.map((row, index) => <TableRow key={String(row.name ?? index)}><TableCell>{String(row.created_at ?? "")}</TableCell><TableCell>{String(row.user ?? "")}</TableCell><TableCell>{String(row.model ?? "")}</TableCell><TableCell>{String(row.input_tokens ?? 0)}</TableCell><TableCell>{String(row.output_tokens ?? 0)}</TableCell><TableCell>{Number(row.estimated_cost_usd ?? 0).toFixed(8)}</TableCell><TableCell>{String(row.status ?? "")}</TableCell></TableRow>)}</TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </PageContainer>
  );
}
