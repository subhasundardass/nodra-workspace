export type DueRecoveryInvoice = {
  invoice_no: string;
  bill_date: string;
  due_date?: string | null;
  party: string;
  party_title?: string;
  broker?: string;
  broker_title?: string;
  invoice_amount: number;
  allocated_amount: number;
  buyer_balance: number;
  factory?: string;
};
export type DueRecoveryResponse = {
  records: DueRecoveryInvoice[];
  buyers: { value: string; label: string }[];
  brokers: { value: string; label: string }[];
  partyBalances: { party: string; party_title: string; balance: number }[];
  buyerAdvances?: { buyer: string; advance_balance: number }[];
};
export function localToday() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function daysOverdue(dueDate: string | null | undefined, asOfDate: string) {
  if (!dueDate) return 0;
  const start = new Date(`${String(dueDate).slice(0, 10)}T00:00:00Z`).getTime();
  const end = new Date(`${asOfDate}T00:00:00Z`).getTime();
  return Number.isFinite(start) && Number.isFinite(end) ? Math.max(0, Math.floor((end - start) / 86_400_000)) : 0;
}
export function outstandingAmount(invoice: DueRecoveryInvoice) {
  return Math.max(0, Number(invoice.invoice_amount ?? 0) - Number(invoice.allocated_amount ?? 0));
}
export function formatCurrency(value: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(Number(value ?? 0));
}
export function formatDate(value: string) {
  const [year, month, day] = String(value ?? "").slice(0, 10).split("-");
  return year && month && day ? `${day}/${month}/${year}` : "—";
}
