import type { UserContext } from "./permission";

/** Evaluate a permission condition against the document and current user. */
export function evaluatePermissionCondition(
  condition: string,
  document: Record<string, unknown>,
  user: UserContext,
  userTerritory?: string,
): boolean {
  try {
    const context = {
      doc: document,
      user: userTerritory === undefined ? user : { ...user, territory: userTerritory },
    };
    const keys = Object.keys(context);
    const values = Object.values(context);
    const evaluate = new Function(...keys, `return ${condition}`);
    return evaluate(...values);
  } catch {
    return false;
  }
}
