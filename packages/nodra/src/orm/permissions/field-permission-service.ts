import type { DocTypeRegistry } from "../../core/doctype/registry";
import type { DocTypeDefinition } from "../../core/doctype/schema";
import type { Document } from "../../core/document/document";
import { hasFieldPermission } from "../../permissions/field-permission";
import type { UserContext } from "../../permissions/permission";
import { PermissionError } from "../errors";
import type { SessionContext } from "../session-context";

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
