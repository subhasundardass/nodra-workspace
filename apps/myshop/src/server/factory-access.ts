/**
 * Application-level factory access rules.
 *
 * Factory assignments are read from the authenticated User document and
 * applied to the Nodra ORM session. Keep this logic in myshop, not packages/nodra.
 */
export type FactoryScopedUser = {
  roles?: string[];
  defaultFactory?: string | null;
};

export function isFactoryUser(user: FactoryScopedUser | null | undefined): boolean {
  return Boolean(user?.roles?.includes("Factory Manager"));
}

export function getAssignedFactory(
  user: FactoryScopedUser | null | undefined,
): string | null {
  if (!isFactoryUser(user)) return null;
  const factory = String(user?.defaultFactory ?? "").trim();
  return factory || null;
}
