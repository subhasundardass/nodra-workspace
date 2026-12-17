/**
 * Persistence for DocType Table fields.
 *
 * Child rows are stored in their own DocType tables and always use the
 * caller-provided query connection so parent and child writes share a transaction.
 */

import type { DocTypeRegistry } from "../../core/doctype/registry";
import type { DocTypeDefinition } from "../../core/doctype/schema";
import type { Document } from "../../core/document/document";
import { generateHash, toTableName } from "../../core/doctype/naming";

export type Row = Record<string, unknown>;

export interface Queryable {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>;
  execute(sql: string, params?: unknown[]): Promise<number>;
}

type Field = DocTypeDefinition["fields"][number];

const NO_COLUMN = new Set([
  "Table",
  "Table MultiSelect",
  "Section Break",
  "Column Break",
  "Tab Break",
  "HTML",
  "Button",
  "Heading",
]);

const ftype = (field: Field): string => field.fieldtype as string;
const isTable = (field: Field): boolean =>
  ftype(field) === "Table" || ftype(field) === "Table MultiSelect";
const hasColumn = (field: Field): boolean => !NO_COLUMN.has(ftype(field));
const opts = (field: Field): string => (field as { options?: string }).options as string;

function ident(name: string): string {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
    throw new Error(`Invalid field name: ${name}`);
  }
  return /[A-Z]/.test(name) ? name : `"${name}"`;
}

/** Owns loading, batching and replacement of child-table rows. */
export class ChildTableRepository {
  constructor(
    private readonly registry: DocTypeRegistry,
    private readonly enabled: boolean,
  ) {}

  hasChildren(meta: DocTypeDefinition): boolean {
    return this.enabled && meta.fields.some(isTable);
  }

  async loadChildren(db: Queryable, meta: DocTypeDefinition, name: string): Promise<Row> {
    const out: Row = {};
    for (const field of meta.fields.filter(isTable)) {
      out[field.fieldname] = await db.query<Row>(
        `SELECT * FROM ${toTableName(opts(field))} WHERE parent = $1 AND parenttype = $2 AND parentfield = $3 ORDER BY idx`,
        [name, meta.name, field.fieldname],
      );
    }
    return out;
  }

  /** Load child rows for many parents with one query per Table field. */
  async loadChildrenBatch(
    db: Queryable,
    meta: DocTypeDefinition,
    parentNames: string[],
  ): Promise<Map<string, Row>> {
    const result = new Map<string, Row>();
    if (parentNames.length === 0) return result;

    const tableFields = meta.fields.filter(isTable);
    for (const name of parentNames) {
      const children: Row = {};
      for (const field of tableFields) children[field.fieldname] = [];
      result.set(name, children);
    }

    const batches = await Promise.all(
      tableFields.map(async (field) => ({
        fieldname: field.fieldname,
        rows: await db.query<Row>(
          `SELECT *
           FROM ${toTableName(opts(field))}
           WHERE parent = ANY($1)
             AND parenttype = $2
             AND parentfield = $3
           ORDER BY parent, idx`,
          [parentNames, meta.name, field.fieldname],
        ),
      })),
    );

    for (const batch of batches) {
      for (const row of batch.rows) {
        const parentName = row.parent;
        if (typeof parentName !== "string") continue;
        const children = result.get(parentName);
        if (!children) continue;
        (children[batch.fieldname] as Row[]).push(row);
      }
    }
    return result;
  }

  /** Replace only child fields present on the document; untouched fields remain unchanged. */
  async saveChildren(
    db: Queryable,
    doc: Document,
    meta: DocTypeDefinition,
    now: Date,
    only?: Set<string>,
  ): Promise<void> {
    for (const field of meta.fields.filter(isTable)) {
      if (only && !only.has(field.fieldname)) continue;
      const rows = doc.get(field.fieldname) as Row[] | undefined;
      if (rows === undefined) continue;

      const child = this.registry.get(opts(field));
      const table = toTableName(child.name);
      await db.execute(
        `DELETE FROM ${table} WHERE parent = $1 AND parenttype = $2 AND parentfield = $3`,
        [doc.name, meta.name, field.fieldname],
      );
      if (rows.length === 0) continue;

      const base: Row = {
        name: "",
        parent: doc.name,
        parenttype: meta.name,
        parentfield: field.fieldname,
        idx: 0,
        owner: doc.owner,
        creation: now,
        modified: now,
        modified_by: doc.modified_by,
        docstatus: 0,
      };
      const childFields = child.fields.filter(hasColumn);
      const columns = [
        ...Object.keys(base),
        ...childFields
          .map((childField) => childField.fieldname)
          .filter((fieldname) => !Object.prototype.hasOwnProperty.call(base, fieldname)),
      ];

      const values = rows.map((row, index) => {
        const data: Row = {
          ...base,
          name: (row.name as string) || generateHash(10),
          idx: index + 1,
        };
        for (const childField of childFields) {
          if (row[childField.fieldname] !== undefined) {
            data[childField.fieldname] = row[childField.fieldname];
          }
        }
        return data;
      });

      // Stay below PostgreSQL's 65,535 bind-parameter limit.
      const batchSize = Math.max(1, Math.floor(60_000 / columns.length));
      for (let offset = 0; offset < values.length; offset += batchSize) {
        const batch = values.slice(offset, offset + batchSize);
        const params: unknown[] = [];
        const tuples = batch.map((data) => {
          const cells = columns.map((column) => {
            if (!Object.prototype.hasOwnProperty.call(data, column)) return "DEFAULT";
            params.push(data[column]);
            return `$${params.length}`;
          });
          return `(${cells.join(", ")})`;
        });
        await db.query(
          `INSERT INTO ${table} (${columns.map(ident).join(", ")}) VALUES ${tuples.join(", ")}`,
          params,
        );
      }
    }
  }
}
