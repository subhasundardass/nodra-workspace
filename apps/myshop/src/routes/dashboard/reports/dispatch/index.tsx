import { createFileRoute } from "@tanstack/react-router";

import { DocTypeListTemplate } from "@/components/doctype/templates/doctype-list-template";

export const Route = createFileRoute("/dashboard/reports/dispatch/")({
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <DocTypeListTemplate
      title="Dispatch Register"
      description="Select filters and generate the report"
      records={[]}
      columns={[]}
      showCreateButton={false}
    />
  );
}
