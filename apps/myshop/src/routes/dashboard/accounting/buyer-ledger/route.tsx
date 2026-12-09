import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/dashboard/accounting/buyer-ledger")({
  component: RouteComponent,
});

function RouteComponent() {
  return <Outlet />;
}
