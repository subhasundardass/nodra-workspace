import {
  DocTypeListTemplate,
  type DocTypeListTemplateProps,
} from "@/components/doctype/templates/doctype-list-template";

/**
 * Shared page shell for operational reports.
 *
 * Report-specific filters, columns, calculations and data loading stay in
 * each report feature. This component keeps the page header, toolbar,
 * table container, totals and empty/loading states consistent.
 */
export function ReportLayout<TRecord extends object>(
  props: DocTypeListTemplateProps<TRecord>,
) {
  return <DocTypeListTemplate {...props} showCreateButton={false} />;
}
