import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/dashboard/accounting/broker-ledger")({
  component: RouteComponent,
});

function RouteComponent() {
  return <Outlet />;
}
