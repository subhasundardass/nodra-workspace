import type { DocTypeDefinition } from "../../core/doctype/schema";
import type { Document } from "../../core/document/document";
import { toTableName } from "../../core/doctype/naming";
import { PermissionError } from "../errors";
import { NotFoundError } from "../../core/errors";
import type { SessionContext } from "../session-context";
import { getSession } from "../session-context";

export type PType = "read" | "write" | "create" | "delete" | "submit" | "cancel";
interface PermRule {
  role: string;
  read?: boolean;
  write?: boolean;
  create?: boolean;
  delete?: boolean;
  submit?: boolean;
  cancel?: boolean;
  if_owner?: boolean;
}
interface PermissionQueryContext { p(value: unknown): string; }
type Row = Record<string, unknown>;
type Field = DocTypeDefinition["fields"][number];
const ftype = (field: Field): string => field.fieldtype as string;
const opts = (field: Field): string => (field as { options?: string }).options as string;
const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
const ident = (name: string): string => {
  if (!IDENT.test(name)) throw new Error(`Invalid field name: ${name}`);
  return /[A-Z]/.test(name) ? name : `"${name}"`;
};

export class DocumentPermissionService {
  constructor(
    private readonly enforcePermissions: boolean,
    private readonly getSession: () => SessionContext | undefined = getSession,
  ) {}

  session(): SessionContext | undefined {
    return this.getSession();
  }

  user(): string | undefined {
    return this.session()?.user;
  }

  docGetter(doc: Document): (key: string) => unknown {
    return (key) =>
      key === "owner" ? doc.owner : key === "name" ? doc.name : doc.get(key);
  }

  /** Resolve what the current session may do. Throws PermissionError when denied. */
  access(
    meta: DocTypeDefinition,
    ptype: PType,
  ): { bypass: boolean; ownerOnly: boolean; s?: SessionContext } {
    if (!this.enforcePermissions)
      return { bypass: true, ownerOnly: false };
    const s = this.session();
    if (!s)
      throw new PermissionError(`No session: cannot ${ptype} ${meta.name}`);
    if (s.user === "Administrator")
      return { bypass: true, ownerOnly: false, s };

    // A scoped Factory Manager must not gain broader access by combining
    // the Factory Manager role with another operational role. Global access
    // is resolved explicitly by the application and does not carry this
    // strict Factory scope.
    const scopedFactoryManager =
      s.roles.includes("Factory Manager") &&
      (s.strictUserPermissions ?? []).includes("Factory");
    const permissionRoles = scopedFactoryManager
      ? ["Factory Manager"]
      : s.roles;
    const rules = (
      (meta as { permissions?: PermRule[] }).permissions ?? []
    ).filter((r) => r[ptype] && permissionRoles.includes(r.role));
    if (rules.length === 0) {
      throw new PermissionError(
        `${s.user} has no ${ptype} permission on ${meta.name}`,
      );
    }
    return { bypass: false, ownerOnly: rules.every((r) => r.if_owner), s };
  }

  /** Per-document check: if_owner rules + user permissions on Link values. */
  checkDocAccess(
    meta: DocTypeDefinition,
    ptype: PType,
    get: (k: string) => unknown,
  ): void {
    const a = this.access(meta, ptype);
    if (a.bypass) return;
    if (a.ownerOnly && get("owner") !== a.s!.user) {
      throw new PermissionError(
        `${a.s!.user} can only ${ptype} their own ${meta.name}`,
      );
    }
    this.checkUserPerms(meta, a.s, get);
  }

  checkUserPerms(
    meta: DocTypeDefinition,
    s: SessionContext | undefined,
    get: (k: string) => unknown,
  ): void {
    if (!this.enforcePermissions || !s || s.user === "Administrator")
      return;
    const up = s.userPermissions ?? {};
    const strictTargets = new Set(s.strictUserPermissions ?? []);
    const own = up[meta.name];
    const nm = get("name");
    if (own && nm !== undefined && nm !== "" && !own.includes(String(nm))) {
      throw new PermissionError(
        `${s.user} is not permitted to access ${meta.name} ${String(nm)}`,
      );
    }
    for (const f of meta.fields) {
      const type = ftype(f);
      if (type !== "Link" && type !== "DynamicLink") continue;
      // A Dynamic Link stores its target DocType in the field named by
      // `options`; apply the same user-permission rule as a static Link once
      // that target is known.
      const target = type === "Link" ? opts(f) : get(opts(f));
      if (typeof target !== "string" || target.length === 0) continue;
      const allowed = up[target];
      if (!allowed && !strictTargets.has(target)) continue;
      const v = get(f.fieldname);
      if (
        (strictTargets.has(target) && (v === undefined || v === null || v === "")) ||
        (allowed && v !== undefined && v !== null && v !== "" &&
          !allowed.includes(String(v)))
      ) {
        throw new PermissionError(
          `${s.user} is not permitted to use ${target} ${String(v ?? "")}`,
        );
      }
    }
  }

  /** SQL conditions that restrict list queries to what the session may read. */
  permClauses(meta: DocTypeDefinition, ctx: PermissionQueryContext): string[] {
    const a = this.access(meta, "read");
    if (a.bypass) return [];
    const s = a.s!;
    const out: string[] = [];
    if (a.ownerOnly) out.push(`t."owner" = ${ctx.p(s.user)}`);
    const up = s.userPermissions ?? {};
    const strictTargets = new Set(s.strictUserPermissions ?? []);
    const own = up[meta.name];
    if (own) out.push(`t."name" = ANY(${ctx.p(own)})`);
    for (const f of meta.fields) {
      const type = ftype(f);
      if (type === "Link") {
        const target = opts(f);
        const allowed = up[target];
        if (!allowed && !strictTargets.has(target)) continue;
        const col = `t.${ident(f.fieldname)}`;
        if (strictTargets.has(target)) {
          out.push(`${col} = ANY(${ctx.p(allowed ?? [])})`);
        } else {
          out.push(`(${col} = ANY(${ctx.p(allowed)}) OR ${col} IS NULL)`);
        }
        continue;
      }

      if (type === "DynamicLink") {
        const targetField = opts(f);
        if (!targetField) continue;

        const targetCol = `t.${ident(targetField)}`;
        const valueCol = `t.${ident(f.fieldname)}`;
        for (const [target, allowed] of Object.entries(up)) {
          const nullRule = strictTargets.has(target) ? "" : ` OR ${valueCol} IS NULL`;
          out.push(
            `(${targetCol} IS DISTINCT FROM ${ctx.p(target)} OR ` +
              `${valueCol} = ANY(${ctx.p(allowed)})${nullRule})`,
          );
        }
        for (const target of strictTargets) {
          if (Object.prototype.hasOwnProperty.call(up, target)) continue;
          out.push(
            `(${targetCol} IS DISTINCT FROM ${ctx.p(target)} OR FALSE)`,
          );
        }
      }
    }
    return out;
  }


  async assertDocAccess(
    query: { queryOne<T>(sql: string, params?: unknown[]): Promise<T | null> },
    meta: DocTypeDefinition,
    name: string,
    ptype: PType,
  ): Promise<void> {
    const a = this.access(meta, ptype);
    if (a.bypass) return;
    const row = await query.queryOne<Row>(
      `SELECT * FROM ${toTableName(meta.name)} WHERE name = $1`,
      [name],
    );
    if (!row) throw new NotFoundError(meta.name, name);
    this.checkDocAccess(meta, ptype, (key) => row[key]);
  }
}
