import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/dashboard/accounting/buyer-payment")({
  component: RouteComponent,
});

function RouteComponent() {
  return <Outlet />;
}
