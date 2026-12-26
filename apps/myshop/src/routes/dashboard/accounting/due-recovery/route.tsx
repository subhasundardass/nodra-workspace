import { createFileRoute, Outlet } from "@tanstack/react-router";
export const Route = createFileRoute("/dashboard/accounting/due-recovery")({ component: () => <Outlet /> });
