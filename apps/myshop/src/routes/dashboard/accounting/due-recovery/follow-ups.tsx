import { useMemo, useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { callMethod } from "@/lib/call-method";
import PageContainer from "@/components/layout/page-container";
import { GlobalToolbar } from "@/components/toolbar";
import { daysOverdue, type DueRecoveryResponse, formatCurrency, formatDate, localToday, outstandingAmount } from "@/features/accounting/due-recovery";

type RecoveryActivity = {
  name: string;
  buyer: string;
  buyer_title?: string;
  invoice?: string;
  contact_date: string;
  contact_type: string;
  contact_person?: string;
  handled_by?: string;
  handled_by_name?: string;
  assigned_to?: string;
  assigned_to_name?: string;
  notes: string;
  response?: string;
  promised_amount?: number;
  promised_date?: string;
  next_follow_up_date?: string;
  status: string;
};

type RecoveryUser = { name: string; full_name: string; email: string };

type ActivityForm = {
  buyer: string;
  invoice: string;
  handled_by: string;
  assigned_to: string;
  contact_type: string;
  contact_person: string;
  notes: string;
  response: string;
  promised_amount: string;
  promised_date: string;
  next_follow_up_date: string;
  status: string;
};

const emptyForm: ActivityForm = {
  buyer: "", invoice: "", handled_by: "", assigned_to: "", contact_type: "Phone", contact_person: "", notes: "",
  response: "", promised_amount: "0", promised_date: "", next_follow_up_date: "", status: "Contacted",
};

export const Route = createFileRoute("/dashboard/accounting/due-recovery/follow-ups")({
  loader: async () => {
    const asOfDate = localToday();
    const [data, activityData] = await Promise.all([
      callMethod<DueRecoveryResponse>("accounting.get_buyer_outstanding_report", { as_of_date: asOfDate, buyer: "All", broker: "All" }),
      callMethod<{ records: RecoveryActivity[]; users: RecoveryUser[] }>("accounting.get_recovery_activities", {}),
    ]);
    return { asOfDate, data, activities: activityData.records ?? [], users: activityData.users ?? [] };
  },
  component: RecoveryFollowUps,
});

function RecoveryFollowUps() {
  const router = useRouter();
  const { asOfDate, data, activities, users } = Route.useLoaderData();
  const [search, setSearch] = useState("");
  const [age, setAge] = useState("all");
  const [profileBuyer, setProfileBuyer] = useState("All");
  const [form, setForm] = useState<ActivityForm>({ ...emptyForm, buyer: data.buyers[0]?.value ?? "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const rows = useMemo(() => (data.records ?? []).map((invoice) => ({ ...invoice, outstanding: outstandingAmount(invoice), overdueDays: daysOverdue(invoice.due_date, asOfDate) })).filter((row) => {
    if (row.outstanding <= 0.01 || row.overdueDays <= 0) return false;
    if (age === "30" && row.overdueDays > 30) return false;
    if (age === "31-60" && (row.overdueDays < 31 || row.overdueDays > 60)) return false;
    if (age === "61-90" && (row.overdueDays < 61 || row.overdueDays > 90)) return false;
    if (age === "90+" && row.overdueDays <= 90) return false;
    const query = search.trim().toLowerCase();
    return !query || [row.invoice_no, row.party, row.party_title, row.broker_title].some((value) => String(value ?? "").toLowerCase().includes(query));
  }).sort((a, b) => b.overdueDays - a.overdueDays), [data.records, asOfDate, age, search]);
  const total = rows.reduce((sum, row) => sum + row.outstanding, 0);
  const profileInvoices = data.records.filter((row) => profileBuyer === "All" || row.party === profileBuyer).map((row) => ({ ...row, outstanding: outstandingAmount(row), overdueDays: daysOverdue(row.due_date, asOfDate) })).filter((row) => row.outstanding > 0.01);
  const profileOutstanding = profileInvoices.reduce((sum, row) => sum + row.outstanding, 0);
  const profileOverdue = profileInvoices.filter((row) => row.overdueDays > 0).reduce((sum, row) => sum + row.outstanding, 0);
  const profileAdvance = (data.buyerAdvances ?? []).filter((row) => profileBuyer === "All" || row.buyer === profileBuyer).reduce((sum, row) => sum + Number(row.advance_balance ?? 0), 0);
  const profileActivities = activities.filter((item) => profileBuyer === "All" || item.buyer === profileBuyer);
  const lastActivity = profileActivities[0];
  const buyerInvoices = data.records.filter((row) => row.party === form.buyer && outstandingAmount(row) > 0.01);

  const updateForm = (key: keyof ActivityForm, value: string) => {
    setForm((current) => ({ ...current, [key]: value, ...(key === "buyer" ? { invoice: "" } : {}) }));
  };

  const saveActivity = async () => {
    setError("");
    setSuccess("");
    if (!form.buyer || !form.notes.trim()) {
      setError("Select a buyer and enter discussion notes.");
      return;
    }
    setSaving(true);
    try {
      await callMethod("accounting.create_recovery_activity", {
        data: {
          ...form,
          promised_amount: Number(form.promised_amount || 0),
        },
      });
      setForm((current) => ({ ...emptyForm, buyer: current.buyer }));
      setSuccess("Recovery activity saved. The interaction has been added to the buyer's history.");
      await router.invalidate();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save recovery activity.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageContainer>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <GlobalToolbar
          title="Recovery Follow-ups"
          description="Manage overdue invoices and keep a permanent record of every buyer interaction."
          actions={[{ id: "receive", label: "Receive Payment", onClick: () => { window.location.href = "/dashboard/accounting/receipt-entry"; } }]}
        />
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border bg-card p-4"><p className="text-xs text-muted-foreground">Invoices to follow up</p><p className="mt-1 text-xl font-semibold tabular-nums">{rows.length}</p></div>
          <div className="rounded-lg border bg-card p-4"><p className="text-xs text-muted-foreground">Follow-up outstanding</p><p className="mt-1 text-xl font-semibold tabular-nums">{formatCurrency(total)}</p></div>
          <div className="rounded-lg border bg-card p-4"><p className="text-xs text-muted-foreground">Recorded interactions</p><p className="mt-1 text-xl font-semibold tabular-nums">{activities.length}</p></div>
        </div>

        <section className="space-y-4 rounded-lg border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Buyer Recovery Profile</h2><p className="text-sm text-muted-foreground">Invoice exposure, advances and latest recovery contact.</p></div><select value={profileBuyer} onChange={(e) => setProfileBuyer(e.target.value)} className="h-[var(--ui-control-md)] w-full rounded-md border bg-background px-3 text-sm sm:w-64"><option value="All">All buyers</option>{data.buyers.map((buyer) => <option key={buyer.value} value={buyer.value}>{buyer.label}</option>)}</select></div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-md bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Invoice Outstanding</p><p className="mt-1 text-lg font-semibold tabular-nums">{formatCurrency(profileOutstanding)}</p></div>
            <div className="rounded-md bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Overdue Exposure</p><p className="mt-1 text-lg font-semibold tabular-nums">{formatCurrency(profileOverdue)}</p></div>
            <div className="rounded-md bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Unallocated Advance</p><p className="mt-1 text-lg font-semibold tabular-nums">{formatCurrency(profileAdvance)}</p></div>
            <div className="rounded-md bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Last Contact</p><p className="mt-1 text-sm font-semibold">{lastActivity ? formatDate(String(lastActivity.contact_date).slice(0,10)) : "No contact recorded"}</p></div>
          </div>
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-muted/50"><tr className="text-left text-xs text-muted-foreground"><th className="px-3 py-2">Invoice</th><th className="px-3 py-2">Buyer</th><th className="px-3 py-2">Due Date</th><th className="px-3 py-2 text-right">Outstanding</th><th className="px-3 py-2 text-right">Overdue</th></tr></thead><tbody>{profileInvoices.slice(0,12).map((row) => <tr key={row.invoice_no} className="border-b odd:bg-muted/30 last:border-0"><td className="px-3 py-2 font-medium">{row.invoice_no}</td><td className="px-3 py-2">{row.party_title || row.party}</td><td className="px-3 py-2">{row.due_date ? formatDate(row.due_date) : "Not set"}</td><td className="px-3 py-2 text-right tabular-nums">{formatCurrency(row.outstanding)}</td><td className="px-3 py-2 text-right">{row.overdueDays > 0 ? `${row.overdueDays} days` : "—"}</td></tr>)}{!profileInvoices.length && <tr><td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">No outstanding invoices for this selection.</td></tr>}</tbody></table></div>
          <p className="text-xs text-muted-foreground">{profileActivities.length} recovery interactions recorded for this selection.</p>
        </section>

        <section className="space-y-4 rounded-lg border bg-card p-4">
          <div>
            <h2 className="font-semibold">Record Buyer Interaction</h2>
            <p className="text-sm text-muted-foreground">Each interaction is saved as a separate record; earlier notes are never overwritten.</p>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          {success && <p className="text-sm text-green-700">{success}</p>}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <label className="space-y-1.5 text-sm"><span className="font-medium">Buyer *</span><select value={form.buyer} onChange={(e) => updateForm("buyer", e.target.value)} className="h-[var(--ui-control-md)] w-full rounded-md border bg-background px-3"><option value="">Select buyer</option>{data.buyers.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}</select></label>
            <label className="space-y-1.5 text-sm"><span className="font-medium">Related Invoice</span><select value={form.invoice} onChange={(e) => updateForm("invoice", e.target.value)} className="h-[var(--ui-control-md)] w-full rounded-md border bg-background px-3"><option value="">Buyer account / multiple invoices</option>{buyerInvoices.map((invoice) => <option key={invoice.invoice_no} value={invoice.invoice_no}>{invoice.invoice_no} · {formatCurrency(outstandingAmount(invoice))}</option>)}</select></label>
            <label className="space-y-1.5 text-sm"><span className="font-medium">Contact Type *</span><select value={form.contact_type} onChange={(e) => updateForm("contact_type", e.target.value)} className="h-[var(--ui-control-md)] w-full rounded-md border bg-background px-3">{["Phone","Visit","Email","WhatsApp","Other"].map((v) => <option key={v}>{v}</option>)}</select></label>
            <label className="space-y-1.5 text-sm"><span className="font-medium">Contact Person</span><Input value={form.contact_person} onChange={(e) => updateForm("contact_person", e.target.value)} placeholder="Person spoken to" /></label>
            <label className="space-y-1.5 text-sm"><span className="font-medium">Handled By</span><select value={form.handled_by} onChange={(e) => updateForm("handled_by", e.target.value)} className="h-[var(--ui-control-md)] w-full rounded-md border bg-background px-3"><option value="">Select employee</option>{users.map((user) => <option key={user.name} value={user.name}>{user.full_name || user.email}</option>)}</select></label>
            <label className="space-y-1.5 text-sm"><span className="font-medium">Next Action Owner</span><select value={form.assigned_to} onChange={(e) => updateForm("assigned_to", e.target.value)} className="h-[var(--ui-control-md)] w-full rounded-md border bg-background px-3"><option value="">Unassigned</option>{users.map((user) => <option key={user.name} value={user.name}>{user.full_name || user.email}</option>)}</select></label>
            <label className="space-y-1.5 text-sm"><span className="font-medium">Recovery Status</span><select value={form.status} onChange={(e) => updateForm("status", e.target.value)} className="h-[var(--ui-control-md)] w-full rounded-md border bg-background px-3">{["Contacted","Payment Promised","Follow-up Required","Disputed","Escalated","Partially Paid","Recovered"].map((v) => <option key={v}>{v}</option>)}</select></label>
            <label className="space-y-1.5 text-sm"><span className="font-medium">Promised Amount</span><Input type="number" min="0" step="0.01" value={form.promised_amount} onChange={(e) => updateForm("promised_amount", e.target.value)} /></label>
            <label className="space-y-1.5 text-sm"><span className="font-medium">Promised Payment Date</span><Input type="date" value={form.promised_date} onChange={(e) => updateForm("promised_date", e.target.value)} /></label>
            <label className="space-y-1.5 text-sm"><span className="font-medium">Next Follow-up Date</span><Input type="date" value={form.next_follow_up_date} onChange={(e) => updateForm("next_follow_up_date", e.target.value)} /></label>
          </div>
          <label className="block space-y-1.5 text-sm"><span className="font-medium">Discussion Notes *</span><textarea rows={3} value={form.notes} onChange={(e) => updateForm("notes", e.target.value)} placeholder="What was discussed with the buyer?" className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
          <label className="block space-y-1.5 text-sm"><span className="font-medium">Buyer Response / Commitment</span><textarea rows={2} value={form.response} onChange={(e) => updateForm("response", e.target.value)} placeholder="Record the buyer's response or commitment" className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
          <div className="flex justify-end"><Button onClick={() => void saveActivity()} disabled={saving || !form.buyer || !form.notes.trim()}>{saving ? "Saving..." : "Save Interaction"}</Button></div>
        </section>

        <section className="space-y-3 rounded-lg border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold">Recovery History</h2><p className="text-sm text-muted-foreground">Saved calls, visits, messages and payment commitments.</p></div><Badge variant="secondary">{activities.length} records</Badge></div>
          {activities.length ? <div className="divide-y">{activities.map((activity) => <article key={activity.name} className="space-y-2 py-3 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-center justify-between gap-2"><div className="font-medium">{activity.buyer_title || activity.buyer} <span className="font-normal text-muted-foreground">· {activity.contact_type}</span></div><Badge variant={activity.status === "Escalated" || activity.status === "Disputed" ? "destructive" : "secondary"}>{activity.status}</Badge></div>
            <p className="whitespace-pre-wrap text-sm">{activity.notes}</p>
            {activity.response && <p className="text-sm text-muted-foreground">Buyer response: {activity.response}</p>}
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"><span>{formatDate(String(activity.contact_date).slice(0, 10))}</span>{activity.invoice && <span>Invoice: {activity.invoice}</span>}{activity.handled_by_name && <span>Handled by: {activity.handled_by_name}</span>}{activity.assigned_to_name && <span>Next owner: {activity.assigned_to_name}</span>}{Number(activity.promised_amount) > 0 && <span>Promise: {formatCurrency(Number(activity.promised_amount))}</span>}{activity.promised_date && <span>Promised: {formatDate(activity.promised_date)}</span>}{activity.next_follow_up_date && <span>Next follow-up: {formatDate(activity.next_follow_up_date)}</span>}</div>
          </article>)}</div> : <p className="py-6 text-center text-sm text-muted-foreground">No recovery interactions recorded yet.</p>}
        </section>

        <section className="space-y-3">
          <div className="flex flex-col gap-3 rounded-lg border bg-card p-4 sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search invoice, buyer or broker" className="pl-9" /></div>
            <select value={age} onChange={(event) => setAge(event.target.value)} className="h-[var(--ui-control-md)] w-full rounded-md border bg-background px-3 text-sm sm:w-48"><option value="all">All overdue</option><option value="30">1–30 days</option><option value="31-60">31–60 days</option><option value="61-90">61–90 days</option><option value="90+">Over 90 days</option></select>
          </div>
          <div className="overflow-hidden rounded-lg border bg-card">
            <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-muted/50"><tr className="border-b text-left text-xs text-muted-foreground"><th className="px-4 py-3">Invoice / Date</th><th className="px-4 py-3">Buyer</th><th className="px-4 py-3">Broker</th><th className="px-4 py-3 text-right">Outstanding</th><th className="px-4 py-3 text-right">Overdue</th><th className="px-4 py-3 text-right">Action</th></tr></thead><tbody>{rows.map((row) => <tr key={row.invoice_no} className="border-b odd:bg-muted/30 last:border-0"><td className="px-4 py-3"><div className="font-medium">{row.invoice_no}</div><div className="text-xs text-muted-foreground">Bill {formatDate(row.bill_date)} · Due {row.due_date ? formatDate(row.due_date) : "Not set"}</div></td><td className="px-4 py-3">{row.party_title || row.party}</td><td className="px-4 py-3">{row.broker_title || "—"}</td><td className="px-4 py-3 text-right font-medium tabular-nums">{formatCurrency(row.outstanding)}</td><td className="px-4 py-3 text-right">{row.overdueDays > 0 ? <Badge variant={row.overdueDays > 60 ? "destructive" : "secondary"}>{row.overdueDays} days</Badge> : "—"}</td><td className="px-4 py-3 text-right"><Button size="sm" variant="outline" asChild><Link to="/dashboard/accounting/receipt-entry">Record receipt</Link></Button></td></tr>)}{!rows.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">No overdue invoices match this filter.</td></tr>}</tbody></table></div>
          </div>
          <p className="text-xs text-muted-foreground">This worklist is calculated from confirmed invoices and posted receipt allocations. Recording a receipt updates the outstanding position automatically. Invoices without a due date are not treated as overdue.</p>
        </section>
      </div>
    </PageContainer>
  );
}
