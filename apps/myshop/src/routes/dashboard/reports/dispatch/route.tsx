import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/dashboard/reports/dispatch")({
  component: RouteComponent,
});

function RouteComponent() {
  return <Outlet />;
}
