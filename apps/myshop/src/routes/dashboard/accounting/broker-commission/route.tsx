import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/dashboard/accounting/broker-commission")(
  {
    component: RouteComponent,
  },
);

function RouteComponent() {
  return <Outlet />;
}
