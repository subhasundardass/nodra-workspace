import type { DocTypeRegistry } from "../../core/doctype/registry";
import type { DocTypeDefinition } from "../../core/doctype/schema";
import type { Document } from "../../core/document/document";
import { hasFieldPermission } from "../../permissions/field-permission";
import type { UserContext } from "../../permissions/permission";
import { PermissionError } from "../errors";
import type { SessionContext } from "../session-context";
import type { ListOptions } from "../types";
import { normalize, type Cond } from "../query/filters";

const AGG =
  /^(count|sum|avg|min|max)\(\s*(distinct\s+)?(\*|[A-Za-z_][A-Za-z0-9_.]*)\s*\)(?:\s+as\s+([A-Za-z_][A-Za-z0-9_]*))?$/i;
const ftype = (field: Field): string => field.fieldtype as string;
const hasColumn = (field: Field): boolean =>
  !["Table", "Table MultiSelect", "Section Break", "Column Break", "Tab Break", "HTML", "Button", "Heading"].includes(ftype(field));

type Row = Record<string, unknown>;
type Field = DocTypeDefinition["fields"][number];
type SessionProvider = () => SessionContext | undefined;

const isTable = (field: Field): boolean =>
  (field.fieldtype as string) === "Table" ||
  (field.fieldtype as string) === "Table MultiSelect";

const childDoctype = (field: Field): string =>
  (field as { options?: string }).options as string;

/** Applies DocType field permissions to ORM document reads and writes. */
export class FieldPermissionService {
  constructor(
    private readonly registry: DocTypeRegistry,
    private readonly enabled: boolean,
    private readonly getSession: SessionProvider,
  ) {}

  /**
   * Enforce field permissions before SQL runs. Post-query row filtering alone
   * is insufficient because aggregates, predicates, sorting and grouping can
   * disclose restricted values without returning the source column.
   */
  assertQueryReadAccess(meta: DocTypeDefinition, options: ListOptions): void {
    if (!this.enabled) return;

    const assertPath = (doctype: DocTypeDefinition, path: string): void => {
      if (!path || path === "*") return;
      const parts = path.split(".");
      let current = doctype;

      for (let index = 0; index < parts.length - 1; index++) {
        const fieldname = parts[index]!;
        const field = current.fields.find((item) => item.fieldname === fieldname);
        if (!field || ftype(field) !== "Link") {
          // The SQL compiler will report invalid paths. Do not infer access
          // through a relation that is not declared in metadata.
          return;
        }
        this.assertReadAccess(current, [fieldname]);
        current = this.registry.get(childDoctype(field));
      }

      this.assertReadAccess(current, [parts[parts.length - 1]!]);
    };

    const assertFilter = (condition: Cond): void => {
      if (condition.doctype && condition.doctype !== meta.name) {
        const childField = meta.fields.find(
          (field) => isTable(field) && childDoctype(field) === condition.doctype,
        );
        if (childField) {
          this.assertReadAccess(meta, [childField.fieldname]);
        }
        const childMeta = this.registry.get(condition.doctype);
        this.assertReadAccess(childMeta, [condition.field]);
        return;
      }

      const parts = condition.field.split(".");
      const table = meta.fields.find((field) => field.fieldname === parts[0] && isTable(field));
      if (table && parts.length === 2) {
        this.assertReadAccess(meta, [table.fieldname]);
        const childMeta = this.registry.get(childDoctype(table));
        this.assertReadAccess(childMeta, [parts[1]!]);
        return;
      }

      assertPath(meta, condition.field);
    };

    for (const field of options.fields ?? []) {
      const aggregate = AGG.exec(field.trim());
      if (aggregate) {
        const argument = aggregate[3]!;
        if (argument !== "*") assertPath(meta, argument);
      } else if (field !== "*") {
        assertPath(meta, field.trim());
      }
    }

    // DISTINCT over the whole row can reveal differences in hidden
    // columns through result cardinality, even when those columns are later
    // removed from each returned object.
    if (
      options.distinct &&
      (!options.fields?.length || options.fields.includes("*"))
    ) {
      this.assertReadAccess(
        meta,
        meta.fields.filter(hasColumn).map((field) => field.fieldname),
      );
    }

    for (const condition of [
      ...normalize(options.filters),
      ...normalize(options.orFilters),
    ]) {
      assertFilter(condition);
    }

    if (options.groupBy) {
      for (const path of options.groupBy.split(",").map((item) => item.trim())) {
        assertPath(meta, path);
      }
    }

    if (options.orderBy) {
      for (const item of options.orderBy.split(",")) {
        const path = item.trim().split(/\s+/)[0]!;
        // Aggregate aliases are checked through their selected expressions.
        const isAggregateAlias = (options.fields ?? []).some((field) => {
          const match = AGG.exec(field.trim());
          return match?.[4] === path;
        });
        if (!isAggregateAlias) assertPath(meta, path);
      }
    }
  }


  /** Remove unreadable custom fields, recursively applying child DocType rules. */
  filterReadableFields(meta: DocTypeDefinition, source: Row): Row {
    if (!this.enabled || !meta.field_permissions?.length) return source;

    const user = this.permissionUser(meta);
    const result: Row = { ...source };
    const standardFields = new Set([
      "name", "owner", "creation", "modified", "modified_by", "docstatus", "idx",
    ]);

    for (const field of meta.fields) {
      if (standardFields.has(field.fieldname)) continue;
      if (
        Object.prototype.hasOwnProperty.call(result, field.fieldname) &&
        !hasFieldPermission(meta, field.fieldname, "read", user, result)
      ) {
        delete result[field.fieldname];
        continue;
      }

      if (isTable(field) && Array.isArray(result[field.fieldname])) {
        const childMeta = this.registry.get(childDoctype(field));
        result[field.fieldname] = (result[field.fieldname] as Row[]).map(
          (child) => this.filterReadableFields(childMeta, child),
        );
      }
    }

    return result;
  }

  /** Reject query operations that reference fields the session cannot read. */
  assertReadAccess(meta: DocTypeDefinition, fieldnames: string[]): void {
    if (!this.enabled || !meta.field_permissions?.length || fieldnames.length === 0) {
      return;
    }

    const user = this.permissionUser(meta);
    const standardFields = new Set([
      "name", "owner", "creation", "modified", "modified_by", "docstatus", "idx",
      "parent", "parenttype", "parentfield",
    ]);

    for (const fieldname of fieldnames) {
      if (standardFields.has(fieldname)) continue;
      if (!hasFieldPermission(meta, fieldname, "read", user)) {
        throw new PermissionError(
          `${user.email} is not permitted to read ${meta.name}.${fieldname}`,
        );
      }
    }
  }

  /** Reject writes to fields the current session cannot modify. */
  assertWriteAccess(
    meta: DocTypeDefinition,
    doc: Document,
    fieldnames: string[],
  ): void {
    if (!this.enabled || !meta.field_permissions?.length || fieldnames.length === 0) {
      return;
    }

    const user = this.permissionUser(meta);
    const values = doc.getData();
    for (const fieldname of fieldnames) {
      if (!hasFieldPermission(meta, fieldname, "write", user, values)) {
        throw new PermissionError(
          `${user.email} is not permitted to write ${meta.name}.${fieldname}`,
        );
      }
    }
  }

  /**
   * Enforce child DocType field permissions for rows submitted through a
   * parent Table field. Existing rows are compared with their persisted
   * snapshots; new rows treat every supplied field as a write.
   */
  assertChildTableWriteAccess(
    meta: DocTypeDefinition,
    doc: Document,
    storedChildren: Row,
  ): void {
    for (const tableField of meta.fields.filter(isTable)) {
      const submitted = doc.get(tableField.fieldname);
      if (!Array.isArray(submitted)) continue;

      const childMeta = this.registry.get(childDoctype(tableField));
      if (!childMeta.field_permissions?.length) continue;

      const persistedRows = Array.isArray(storedChildren[tableField.fieldname])
        ? (storedChildren[tableField.fieldname] as Row[])
        : [];
      const persistedByName = new Map<string, Row>();
      for (const persistedRow of persistedRows) {
        if (typeof persistedRow.name === "string") {
          persistedByName.set(persistedRow.name, persistedRow);
        }
      }

      for (const value of submitted) {
        if (!value || typeof value !== "object") continue;
        const row: Row =
          value instanceof Document ? value.getData() : (value as Row);
        const previous =
          typeof row.name === "string"
            ? persistedByName.get(row.name)
            : undefined;

        const changedFields = childMeta.fields
          .filter(
            (field) =>
              row[field.fieldname] !== undefined &&
              !this.sameFieldValue(
                row[field.fieldname],
                previous?.[field.fieldname],
              ),
          )
          .map((field) => field.fieldname);

        if (changedFields.length === 0) continue;

        const childDoc = new Document(childMeta, {
          ...(previous ?? {}),
          ...row,
          _isNew: !previous,
        });
        this.assertWriteAccess(childMeta, childDoc, changedFields);
      }
    }
  }

  private sameFieldValue(left: unknown, right: unknown): boolean {
    if (Object.is(left, right)) return true;
    if (left === undefined || right === undefined) return false;
    try {
      return JSON.stringify(left) === JSON.stringify(right);
    } catch {
      return false;
    }
  }

  private permissionUser(meta: DocTypeDefinition): UserContext {
    const session = this.getSession();
    if (!session) {
      throw new PermissionError(
        `No session: cannot enforce field permissions for ${meta.name}`,
      );
    }

    return {
      email: session.user,
      roles:
        session.user === "Administrator" && !session.roles.includes("Administrator")
          ? [...session.roles, "Administrator"]
          : session.roles,
    };
  }
}
