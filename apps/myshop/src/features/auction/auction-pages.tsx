import { useState } from "react";
import { useNavigate, useRouter } from "@tanstack/react-router";
import type { DocTypeDefinition } from "nodra";
import { toast } from "sonner";

import { DocTypeFormTemplate } from "@/components/doctype/templates/doctype-form-template";
import { DateField } from "@/components/doctype/fields/date-field";
import { LinkField } from "@/components/doctype/fields/link-field";
import { Input } from "@/components/ui/input";
import { callMethod } from "@/lib/call-method";

type RecordData = Record<string, unknown>;
type FieldMeta = {
  fieldname: string;
  label?: string;
  fieldtype?: string;
  options?: string | string[];
  reqd?: boolean;
  read_only?: boolean;
  default?: unknown;
};

export function AuctionListPage({
  title,
  records,
  columns,
  createPath,
  dispatchTransfers = false,
}: {
  title: string;
  records: RecordData[];
  columns: { key: string; label: string }[];
  createPath: string;
  dispatchTransfers?: boolean;
}) {
  const navigate = useNavigate();
  const router = useRouter();
  const [working, setWorking] = useState<string | null>(null);

  async function dispatch(name: string) {
    setWorking(name);
    try {
      await callMethod("auction.transfer.dispatch", { name });
      toast.success("Auction Transfer dispatched and stock moved to the warehouse.");
      await router.invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to dispatch transfer.");
    } finally {
      setWorking(null);
    }
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold">{title}</h1>
          <p className="text-sm text-muted-foreground">{records.length} records</p>
        </div>
        <div className="flex items-center gap-2">
          {title === "Auction Catalogues" && (
            <button type="button" className="h-8 rounded-md border px-3 text-sm" onClick={() => navigate({ to: "/dashboard/auction/catalogue-lots" as never })}>
              Catalogue Lots
            </button>
          )}
          <button type="button" className="h-8 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground" onClick={() => navigate({ to: createPath as never })}>
            Create {title}
          </button>
        </div>
      </div>
      <div className="min-w-0 overflow-x-auto rounded-md border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr>{columns.map((column) => <th key={column.key} className="whitespace-nowrap px-3 py-2 text-left font-medium">{column.label}</th>)}{dispatchTransfers && <th className="px-3 py-2 text-right font-medium">Action</th>}</tr>
          </thead>
          <tbody>
            {records.length === 0 ? (
              <tr><td colSpan={columns.length + (dispatchTransfers ? 1 : 0)} className="px-3 py-10 text-center text-muted-foreground">No records found.</td></tr>
            ) : records.map((record, index) => (
              <tr key={String(record.name ?? index)} className="border-t">
                {columns.map((column) => <td key={column.key} className="whitespace-nowrap px-3 py-2">{String(record[column.key] ?? "—")}</td>)}
                {dispatchTransfers && <td className="px-3 py-2 text-right">
                  {String(record.workflow_state ?? "Draft") === "Draft" ? (
                    <button type="button" disabled={working === String(record.name)} className="h-7 rounded border px-2 text-xs disabled:opacity-50" onClick={() => void dispatch(String(record.name))}>
                      {working === String(record.name) ? "Dispatching..." : "Dispatch"}
                    </button>
                  ) : <span className="text-muted-foreground">{String(record.workflow_state ?? "—")}</span>}
                </td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function AuctionCreatePage({
  doctype,
  title,
  listPath,
  method,
}: {
  doctype: DocTypeDefinition;
  title: string;
  listPath: string;
  method?: string;
}) {
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);

  async function submit(values: RecordData) {
    setSaving(true);
    try {
      if (method) {
        await callMethod(method, values);
      } else {
        await callMethod("document.create", { doctype: doctype.name, doc: values });
      }
      toast.success(title + " created successfully.");
      await navigate({ to: listPath as never });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to save " + title + ".");
    } finally {
      setSaving(false);
    }
  }

  const fields = (doctype.fields ?? []) as FieldMeta[];
  const today = new Date().toLocaleDateString("en-CA");
  const initialValues = Object.fromEntries(
    fields
      .filter((field) => field.default === "Today")
      .map((field) => [field.fieldname, today]),
  );

  return (
    <DocTypeFormTemplate
      title={title}
      doctype={doctype}
      mode="create"
      saving={saving}
      initialValues={initialValues}
      onSubmit={submit}
      onCancel={() => void navigate({ to: listPath as never })}
    >
      {(form) => (
        <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
          {fields.filter((field) => field.fieldname && !field.read_only && field.fieldtype !== "Table").map((field) => (
            <form.Field key={field.fieldname} name={field.fieldname}>
              {(control) => {
                const name = field.fieldname;
                const label = field.label ?? name;
                const value = control.state.value;
                return (
                  <div key={name} className="min-w-0 space-y-1.5">
                    <label htmlFor={name} className="text-sm font-medium">{label}{field.reqd && <span className="ml-1 text-destructive">*</span>}</label>
                    {field.fieldtype === "Link" ? (
                      <LinkField doctype={String(field.options ?? "")} value={String(value ?? "")} onChange={control.handleChange} required={field.reqd ?? false} className="w-full" />
                    ) : field.fieldtype === "Date" ? (
                      <DateField id={name} name={name} value={String(value ?? "")} onChange={control.handleChange} required={field.reqd ?? false} className="w-full" />
                    ) : field.fieldtype === "Select" ? (
                      <select id={name} name={name} value={String(value ?? "")} onChange={(event) => control.handleChange(event.target.value)} className="h-9 w-full rounded-md border bg-background px-3 text-sm">
                        <option value="">Select {label}</option>
                        {(Array.isArray(field.options) ? field.options : String(field.options ?? "").split("\n").filter(Boolean)).map((option) => <option key={option} value={option}>{option}</option>)}
                      </select>
                    ) : field.fieldtype === "SmallText" || field.fieldtype === "Text" ? (
                      <textarea id={name} name={name} value={String(value ?? "")} onChange={(event) => control.handleChange(event.target.value)} rows={3} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
                    ) : (
                      <Input id={name} name={name} type={["Int", "Float", "Currency", "Percent"].includes(field.fieldtype ?? "") ? "number" : "text"} step={field.fieldtype === "Int" ? "1" : "any"} value={String(value ?? "")} required={field.reqd ?? false} onChange={(event) => control.handleChange(event.target.value)} className="h-8 bg-background" />
                    )}
                  </div>
                );
              }}
            </form.Field>
          ))}
        </div>
      )}
    </DocTypeFormTemplate>
  );
}

export async function loadAuctionList(doctype: string) {
  const result = await callMethod<{ documents: RecordData[] }>("document.list", {
    doctype,
    limit: 500,
    offset: 0,
  });
  return result.documents ?? [];
}

export async function loadAuctionDocType(name: string) {
  const result = await callMethod<{ doctype: DocTypeDefinition }>("nodra.doctype.get", { name });
  if (!result.doctype) throw new Error(`DocType "${name}" is not registered.`);
  return result.doctype;
}
