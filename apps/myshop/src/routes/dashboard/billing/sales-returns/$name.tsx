import { useState } from "react";
import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import type { DocTypeDefinition } from "nodra";
import { toast } from "sonner";

import { DocTypeFormTemplate } from "@/components/doctype/templates/doctype-form-template";
import type { GlobalToolbarAction } from "@/components/toolbar/global-toolbar";
import { callMethod } from "@/lib/call-method";

type ReturnDoc = {
  name: string;
  return_date: string;
  sales_invoice: string;
  buyer: string;
  broker: string;
  receiving_location_type: string;
  receiving_factory: string;
  receiving_warehouse: string;
  reason: string;
  remarks: string;
  total_bags: number;
  total_kgs: number;
  return_amount: number;
  workflow_state: string;
  docstatus: number;
  items: Array<{
    lot: string;
    mark_brand: string;
    grade: string;
    return_bags: number;
    return_kgs: number;
    rate: number;
    amount: number;
  }>;
};

type DetailData = { doctype: DocTypeDefinition; document: ReturnDoc };

function formatNumber(value: number, decimals = 0) {
  return Number(value ?? 0).toLocaleString("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export const Route = createFileRoute("/dashboard/billing/sales-returns/$name")({
  loader: async ({ params }): Promise<DetailData> => {
    const [doctypeResult, returnResult] = await Promise.all([
      callMethod<{ doctype: DocTypeDefinition }>("nodra.doctype.get", { name: "SalesReturn" }),
      callMethod<{ document: ReturnDoc }>("salesreturn.get", { name: params.name }),
    ]);
    if (!doctypeResult.doctype) throw new Error('DocType "SalesReturn" is not registered.');
    if (!returnResult.document) throw new Error(`Sales Return "${params.name}" was not found.`);
    return { doctype: doctypeResult.doctype, document: returnResult.document };
  },
  component: SalesReturnDetail,
});

function SalesReturnDetail() {
  const { doctype, document } = Route.useLoaderData();
  const navigate = useNavigate();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const status = Number(document.docstatus);

  async function runAction(action: "confirm" | "cancel") {
    if (busy) return;
    const accepted = window.confirm(
      action === "confirm"
        ? "Confirm this Sales Return and add the returned quantities to stock?"
        : "Cancel this Sales Return and reverse its stock receipt?",
    );
    if (!accepted) return;

    setBusy(true);
    try {
      await callMethod(`salesreturn.${action}`, { name: document.name });
      toast.success(action === "confirm"
        ? "Sales Return confirmed and stock received."
        : "Sales Return cancelled and stock reversed.");
      await router.invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to process Sales Return.");
    } finally {
      setBusy(false);
    }
  }

  const toolbarActions: GlobalToolbarAction[] = [];
  if (status === 0) {
    toolbarActions.push({
      id: "confirm-return",
      label: busy ? "Confirming..." : "Confirm Return",
      variant: "default",
      disabled: busy,
      onClick: () => void runAction("confirm"),
    });
  } else if (status === 51) {
    toolbarActions.push({
      id: "cancel-return",
      label: busy ? "Cancelling..." : "Cancel Return",
      variant: "destructive",
      disabled: busy,
      onClick: () => void runAction("cancel"),
    });
  }

  const location = document.receiving_location_type === "Factory"
    ? document.receiving_factory
    : document.receiving_warehouse;
  const viewDoctype = { ...doctype, workflow: undefined } as DocTypeDefinition;

  return (
    <DocTypeFormTemplate
      title="Sales Return"
      doctype={viewDoctype}
      mode="view"
      initialValues={document as unknown as Record<string, unknown>}
      documentStatus={document.workflow_state}
      toolbarActions={toolbarActions}
      onSubmit={async () => undefined}
      onCancel={() => navigate({ to: "/dashboard/billing/sales-returns" })}
    >
      {() => (
        <div className="space-y-3">
          <section className="space-y-3 rounded-md border bg-card p-3 md:p-4">
            <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {[
                ["Return No.", document.name],
                ["Return Date", document.return_date],
                ["Sales Invoice", document.sales_invoice],
                ["Buyer", document.buyer],
                ["Broker", document.broker],
                ["Receiving Location", location],
                ["Location Type", document.receiving_location_type],
                ["Reason", document.reason],
              ].map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  {label === "Sales Invoice" ? (
                    <Link to="/dashboard/billing/sales-invoice/$name" params={{ name: document.sales_invoice }} className="break-words text-sm font-medium text-primary hover:underline">{value || "—"}</Link>
                  ) : (
                    <p className="break-words text-sm font-medium">{value || "—"}</p>
                  )}
                </div>
              ))}
            </div>
            {document.remarks && <div><p className="text-xs text-muted-foreground">Remarks</p><p className="whitespace-pre-wrap text-sm">{document.remarks}</p></div>}
          </section>

          <section className="space-y-3 rounded-md border bg-card p-3 md:p-4">
            <h3 className="text-sm font-semibold">Returned Items</h3>
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full min-w-[680px] text-sm">
                <thead className="bg-muted/50"><tr>{["Lot", "Brand", "Grade", "Return Bags", "Return Kgs", "Rate", "Amount"].map((label) => <th key={label} className="whitespace-nowrap px-3 py-2 text-left text-xs font-semibold">{label}</th>)}</tr></thead>
                <tbody>
                  {(document.items ?? []).map((item, index) => (
                    <tr key={index} className="border-t">
                      <td className="px-3 py-2">{item.lot}</td>
                      <td className="px-3 py-2">{item.mark_brand}</td>
                      <td className="px-3 py-2">{item.grade}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatNumber(item.return_bags)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatNumber(item.return_kgs, 3)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatNumber(item.rate, 2)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatNumber(item.amount, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="rounded-md bg-muted/50 p-3"><p className="text-xs text-muted-foreground">Total Bags</p><p className="text-lg font-semibold tabular-nums">{formatNumber(document.total_bags)}</p></div>
              <div className="rounded-md bg-muted/50 p-3"><p className="text-xs text-muted-foreground">Total Kgs</p><p className="text-lg font-semibold tabular-nums">{formatNumber(document.total_kgs, 3)}</p></div>
              <div className="rounded-md bg-muted/50 p-3"><p className="text-xs text-muted-foreground">Return Amount</p><p className="text-lg font-semibold tabular-nums">{formatNumber(document.return_amount, 2)}</p></div>
            </div>
          </section>
        </div>
      )}
    </DocTypeFormTemplate>
  );
}
