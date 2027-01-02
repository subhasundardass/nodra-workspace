import { useState } from "react";
import {
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import type { DocTypeDefinition } from "nodra";
import { toast } from "sonner";

import { DocTypeFormTemplate } from "@/components/doctype/templates/doctype-form-template";
import { TeaTestingForm } from "@/features/tea-testing/form";
import { callMethod } from "@/lib/call-method";

type DocumentRecord = Record<string, unknown>;
type FormValues = Record<string, unknown>;

type RouteData = {
  doctype: DocTypeDefinition;
  lot: DocumentRecord;
  document: DocumentRecord | null;
};

export const Route = createFileRoute("/dashboard/tea-testing/$name")({
  loader: async ({ params }): Promise<RouteData> => {
    const [doctypeResult, lotResult, testingResult] = await Promise.all([
      callMethod<{ doctype: DocTypeDefinition }>("nodra.doctype.get", {
        name: "TeaTesting",
      }),

      callMethod<{ document: DocumentRecord }>("document.get", {
        doctype: "Lots",
        name: params.name,
      }),

      callMethod<{ documents: DocumentRecord[] }>("document.list", {
        doctype: "TeaTesting",
        filters: {
          lot: params.name,
          docstatus: ["!=", 98],
        },
        fields: ["name", "lot", "docstatus"],
        limit: 2,
        offset: 0,
      }),
    ]);

    if (!doctypeResult.doctype) {
      throw new Error('DocType "TeaTesting" is not registered.');
    }

    const lot = lotResult.document;

    if (!lot) {
      throw new Error(`Lot "${params.name}" was not found.`);
    }

    if (lot.docstatus !== 51) {
      throw new Error("Only confirmed Lots can be tested.");
    }

    const tests = testingResult.documents ?? [];

    if (tests.length > 1) {
      throw new Error(
        "Multiple testing records exist for this Lot. Please resolve them before continuing.",
      );
    }

    const testName = tests[0]?.name;

    const document =
      typeof testName === "string"
        ? (
            await callMethod<{ document: DocumentRecord }>("document.get", {
              doctype: "TeaTesting",
              name: testName,
            })
          ).document
        : null;

    return {
      doctype: doctypeResult.doctype,
      lot,
      document,
    };
  },

  component: TeaTestingRoute,
});

function TeaTestingRoute() {
  const { doctype, lot, document } = Route.useLoaderData();
  const navigate = useNavigate();
  const router = useRouter();
  const [saving, setSaving] = useState(false);

  const initialValues: FormValues = document
    ? {
        ...document,
        tested_grade: document.tested_grade ?? document.incoming_grade ?? "",
        incoming_grade: document.incoming_grade ?? "",
        tested_brand: document.tested_brand ?? document.incoming_brand ?? "",
        incoming_brand: document.incoming_brand ?? lot.original_brand ?? "",
        sample_date:
          document.sample_date ?? new Date().toLocaleDateString("en-CA"),
        quality_score: document.quality_score ?? 0,
      }
    : {
        lot: lot.name,
        incoming_grade: lot.grade ?? "",
        tested_grade: lot.grade ?? "",
        incoming_brand: lot.brand ?? "",
        tested_brand: lot.original_brand ?? "",
        sample_date: new Date().toLocaleDateString("en-CA"),
        quality_score: 0,
      };

  async function handleSubmit(values: FormValues) {
    const lotName = String(lot.name ?? "").trim();

    if (!lotName) {
      toast.error("Lot ID is missing. Cannot save Tea Testing.");
      console.error("TeaTesting: missing lot.name", lot);
      return;
    }

    setSaving(true);

    try {
      // Numeric fields must reach DocType validation as numbers, not input strings.
      const toOptionalNumber = (
        value: unknown,
        fieldLabel: string,
      ): number | null => {
        if (value === undefined || value === null || value === "") return null;

        const numericValue = typeof value === "number" ? value : Number(value);

        if (!Number.isFinite(numericValue)) {
          throw new Error(`${fieldLabel} must be a valid number.`);
        }

        return numericValue;
      };

      const doc: FormValues = {
        ...values,
        lot: lotName,
        incoming_grade: lot.grade ?? "",
        incoming_brand: lot.brand ?? "",
        quality_score:
          toOptionalNumber(values.quality_score, "Tester Quality Score") ?? 0,
        manager_quality_score: toOptionalNumber(
          values.manager_quality_score,
          "Manager Quality Score",
        ),
      };

      const isUpdate = Boolean(document?.name);

      if (isUpdate) {
        await callMethod("document.update", {
          doctype: "TeaTesting",
          name: String(document!.name),
          doc,
        });
      } else {
        await callMethod("document.create", {
          doctype: "TeaTesting",
          doc,
        });
      }

      toast.success(
        isUpdate ? "Testing record updated." : "Testing record created.",
      );

      await navigate({ to: "/dashboard/tea-testing", search: { page: 1, pageSize: 20 } });
      await router.invalidate();
    } catch (error) {
      console.error("TeaTesting save failed:", error);

      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to save testing record.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <DocTypeFormTemplate
      title="Tea Testing"
      doctype={doctype}
      mode={document ? "edit" : "create"}
      initialValues={initialValues}
      saving={saving}
      onSubmit={handleSubmit}
      onCancel={() => navigate({ to: "/dashboard/tea-testing", search: { page: 1, pageSize: 20 } })}

      onWorkflowAction={async (action) => {
        if (action === "Reopen") {
          // Reload the persisted Draft document so the form and save handler
          // both use the latest workflow state after reopening.
          await router.invalidate();
          return;
        }

        if (action === "Confirm" || action === "Cancel") {
          await navigate({ to: "/dashboard/tea-testing", search: { page: 1, pageSize: 20 } });
          await router.invalidate();
        }
      }}
    >
      {(form) => <TeaTestingForm form={form} lot={lot} />}
    </DocTypeFormTemplate>
  );
}
