/**
 * Request-scoped ORM session context.
 *
 * Kept independent from document persistence so request handlers, scripts,
 * and background jobs can establish a session without depending on the ORM.
 */

import { AsyncLocalStorage } from "node:async_hooks";

export interface SessionContext {
  user: string;
  roles: string[];
  /** Optional server-selected roles used for document permission evaluation. */
  permissionRoles?: string[];
  /** e.g. { Branch: ['BR-01'] } -> user only sees docs linked to that branch. */
  userPermissions?: Record<string, string[]>;
  /**
   * Link targets whose user-permission scope is mandatory.
   * Unlike ordinary user permissions, null/empty links are not visible or writable.
   */
  strictUserPermissions?: string[];
  /** Server-owned defaults applied when a scoped user creates a document. */
  documentDefaults?: Record<string, Record<string, unknown>>;
}

// Keep one store even when the package is loaded through multiple entry points.
const SESSION_KEY = Symbol.for("nodra.sessionStore");
const globalStore = globalThis as typeof globalThis & {
  [SESSION_KEY]?: AsyncLocalStorage<SessionContext>;
};
const sessionStore = (globalStore[SESSION_KEY] ??= new AsyncLocalStorage<SessionContext>());

/** Run a callback in the context of an authenticated user. */
export function runWithSession<T>(ctx: SessionContext, fn: () => T): T {
  return sessionStore.run(ctx, fn);
}

/** Return the session associated with the current asynchronous execution. */
export function getSession(): SessionContext | undefined {
  return sessionStore.getStore();
}

/** Run a trusted script as Administrator. */
export function runAsAdministrator<T>(fn: () => T): T {
  return runWithSession({ user: "Administrator", roles: ["Administrator"] }, fn);
}
