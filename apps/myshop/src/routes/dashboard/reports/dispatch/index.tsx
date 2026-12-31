import { createFileRoute } from "@tanstack/react-router";
import { RegisterReportPage } from "@/features/reports/register-report";

export const Route = createFileRoute("/dashboard/reports/dispatch/")({
  component: DispatchRegisterRoute,
});

function DispatchRegisterRoute() {
  return (
    <RegisterReportPage
      title="Dispatch Register"
      method="dispatch.report.index"
      dateLabel="Dispatch / Sale Date"
      amountLabel="Amount"
    />
  );
}
