import { createFileRoute } from "@tanstack/react-router";
import { RegisterReportPage } from "@/features/reports/register-report";

export const Route = createFileRoute("/dashboard/reports/invoice/")({
  component: InvoiceRegisterRoute,
});

function InvoiceRegisterRoute() {
  return (
    <RegisterReportPage
      title="Invoice Register"
      method="salesinvoice.register_report"
      dateLabel="Invoice / Dispatch Date"
      amountLabel="Invoice Amount"
    />
  );
}
