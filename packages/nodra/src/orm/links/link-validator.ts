import type { DocTypeDefinition } from "../../core/doctype/schema";
import type { Document } from "../../core/document/document";
import { toTableName } from "../../core/doctype/naming";
import type { Queryable } from "../child-table/repository";

type Field = DocTypeDefinition["fields"][number];
const fieldType = (field: Field): string => field.fieldtype as string;
const options = (field: Field): string => (field as { options?: string }).options as string;

/** Validates Link and DynamicLink values against their target DocTypes. */
export class LinkValidator {
  async validate(
    db: Queryable,
    doc: Document,
    meta: DocTypeDefinition,
  ): Promise<void> {
    const valuesByTarget = new Map<string, Array<{ fieldname: string; value: string }>>();

    for (const field of meta.fields) {
      const rawValue = doc.get(field.fieldname);
      if (rawValue === undefined || rawValue === null || rawValue === "") continue;

      let target: string | undefined;
      if (fieldType(field) === "Link") {
        target = options(field);
      } else if (fieldType(field) === "DynamicLink") {
        const dynamicTarget = doc.get(options(field));
        target =
          typeof dynamicTarget === "string" && dynamicTarget.trim()
            ? dynamicTarget
            : undefined;
      }

      if (!target) continue;
      const entries = valuesByTarget.get(target) ?? [];
      entries.push({ fieldname: field.fieldname, value: String(rawValue) });
      valuesByTarget.set(target, entries);
    }

    // Batch by target DocType and use the caller's active connection.
    for (const [target, entries] of valuesByTarget) {
      const requestedNames = [...new Set(entries.map((entry) => entry.value))];
      const rows = await db.query<{ name: string }>(
        `SELECT name FROM ${toTableName(target)} WHERE name = ANY($1)`,
        [requestedNames],
      );
      const foundNames = new Set(rows.map((row) => row.name));

      for (const entry of entries) {
        if (!foundNames.has(entry.value)) {
          throw new Error(`Could not find ${entry.fieldname}: ${target} ${entry.value}`);
        }
      }
    }
  }
}
