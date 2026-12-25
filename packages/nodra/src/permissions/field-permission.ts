import type {
  DocTypeDefinition,
  FieldPermissionRule,
} from "../core/doctype/schema";
import { PermissionError } from "../core/errors";
import { getUserPermissionRoles, type UserContext } from "./permission";

export type { FieldPermissionRule };

type FieldPermissionAction = "read" | "write";

function evaluateCondition(
  condition: string,
  document: Record<string, unknown>,
  user: UserContext,
): boolean {
  try {
    const doc = { doc: document, user };
    const keys = Object.keys(doc);
    const values = Object.values(doc);

    const func = new Function(...keys, `return ${condition}`);
    return func(...values);
  } catch {
    return false;
  }
}

function matchingRules(
  doctype: DocTypeDefinition,
  user: UserContext,
): FieldPermissionRule[] {
  return (doctype.field_permissions ?? []).filter((rule) =>
    getUserPermissionRoles(user).includes(rule.role),
  );
}

function ruleAllowsField(
  rule: FieldPermissionRule,
  fieldname: string,
  action: FieldPermissionAction,
  document?: Record<string, unknown>,
  user?: UserContext,
): boolean {
  const allowedFields = action === "read" ? rule.read : rule.write;
  if (!allowedFields.includes("*") && !allowedFields.includes(fieldname)) {
    return false;
  }

  // Conditions need a row context. Without one, fail closed.
  if (rule.condition) {
    if (!document || !user) return false;
    return evaluateCondition(rule.condition, document, user);
  }

  return true;
}

export function hasFieldPermission(
  doctype: DocTypeDefinition,
  fieldname: string,
  action: FieldPermissionAction,
  user: UserContext,
  document?: Record<string, unknown>,
): boolean {
  const field = doctype.fields.find((f) => f.fieldname === fieldname);

  if (!field) return false;

  if (action === "write" && field.read_only) {
    return false;
  }

  if (
    getUserPermissionRoles(user).includes("System Manager") ||
    getUserPermissionRoles(user).includes("Administrator")
  ) {
    return true;
  }

  // Permissions from multiple roles are additive: any matching role may
  // grant access. A conditional grant must pass for this document.
  return matchingRules(doctype, user).some((rule) =>
    ruleAllowsField(rule, fieldname, action, document, user),
  );
}

export function getVisibleFields(
  doctype: DocTypeDefinition,
  user: UserContext,
): string[] {
  const rules = matchingRules(doctype, user).filter((rule) => !rule.condition);
  if (rules.some((rule) => rule.read.includes("*"))) {
    return doctype.fields.map((field) => field.fieldname);
  }

  return [...new Set(rules.flatMap((rule) => rule.read))].filter((fieldname) =>
    doctype.fields.some((field) => field.fieldname === fieldname),
  );
}

export function getEditableFields(
  doctype: DocTypeDefinition,
  user: UserContext,
): string[] {
  const rules = matchingRules(doctype, user).filter((rule) => !rule.condition);
  const allowed = rules.some((rule) => rule.write.includes("*"))
    ? doctype.fields.filter((field) => !field.read_only).map((field) => field.fieldname)
    : rules.flatMap((rule) => rule.write);

  return [...new Set(allowed)].filter((fieldname) => {
    const field = doctype.fields.find((item) => item.fieldname === fieldname);
    return !!field && !field.read_only;
  });
}

export function filterDocumentByFieldPermissions(
  doctype: DocTypeDefinition,
  document: Record<string, unknown>,
  user: UserContext,
): Record<string, unknown> {
  const filtered: Record<string, unknown> = {};

  for (const field of doctype.fields) {
    if (
      Object.prototype.hasOwnProperty.call(document, field.fieldname) &&
      hasFieldPermission(doctype, field.fieldname, "read", user, document)
    ) {
      filtered[field.fieldname] = document[field.fieldname];
    }
  }

  return filtered;
}

export function assertFieldPermission(
  doctype: DocTypeDefinition,
  fieldname: string,
  action: FieldPermissionAction,
  user: UserContext,
  document?: Record<string, unknown>,
): void {
  const field = doctype.fields.find((f) => f.fieldname === fieldname);
  if (!field) {
    throw new PermissionError(
      doctype.name,
      action,
      `Field "${fieldname}" not found in ${doctype.name}`,
    );
  }

  if (!hasFieldPermission(doctype, fieldname, action, user, document)) {
    throw new PermissionError(
      doctype.name,
      action,
      `You do not have permission to ${action} field "${fieldname}"`,
    );
  }
}
