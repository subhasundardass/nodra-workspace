# Nodra Code Assistant Guide

> **Mandatory reading and working rules for every AI coding assistant, agent, and human contributor.**
>
> Before changing code, understand the current implementation of `packages/nodra`. Do not assume that an older design document, an example from another framework, or a previous conversation describes the code that exists today.

## 1. Mission and project boundaries

Nodra is a metadata-driven application framework built with Node.js, TypeScript, and PostgreSQL. The repository is a pnpm monorepo:

- `packages/nodra` — the reusable Nodra framework. Framework-level behavior belongs here.
- `apps/*` — applications built on Nodra. Application-specific DocTypes, controllers, methods, and business rules belong in the relevant app.
- `docs/*` — documentation and architectural decisions.

The framework must remain reusable. Do not move MJB Tea ERP or any other application's business rules into the Nodra package.

### Non-negotiable principles

1. **DocType metadata is the source of truth** for a DocType's fields, database-backed columns, and metadata-driven behavior.
2. **One canonical implementation per responsibility.** Do not create parallel or duplicate paths for the same behavior.
3. **Keep the framework small and understandable.** Prefer the simplest design that correctly solves the problem.
4. **Preserve public APIs unless a breaking change is explicitly intended and documented.**
5. **Protect existing applications.** A framework improvement is incomplete if it breaks an app that uses the framework.
6. **Verify before claiming.** Never say tests, typecheck, lint, migrations, or app compatibility passed unless they were actually run and passed.

## 2. Mandatory architecture discovery before coding

At the beginning of a task, inspect the current branch and working tree. Then read the relevant implementation before proposing or editing code.

### Start here

Read these files first:

- `packages/nodra/package.json` — package exports, dependencies, and supported scripts.
- `packages/nodra/src/index.ts` — public package API and export boundaries.
- `packages/nodra/src/app/nodra-app.ts` — application bootstrap and dependency composition.
- `packages/nodra/src/core/doctype/schema.ts` — DocType and field metadata contracts.
- `packages/nodra/src/core/doctype/registry.ts` — metadata registration and lookup.
- `packages/nodra/src/core/doctype/loader.ts` — loading DocType definitions.
- `packages/nodra/src/core/document/document.ts` — runtime Document representation and change tracking.
- `packages/nodra/src/orm/crud.ts` — persistence, validation, permissions, transactions, child tables, and workflow integration.
- `packages/nodra/src/database/connection.ts` — PostgreSQL connection and query execution.
- `packages/nodra/src/database/query-builder.ts` — SQL query construction.
- `packages/nodra/src/database/schema-sync.ts` — DDL generation from DocType metadata.
- `packages/nodra/src/database/transaction.ts` — transaction boundary and rollback behavior.
- `packages/nodra/src/core/validation/validator.ts` — document validation.
- `packages/nodra/src/core/doctype/naming.ts` — naming and table-name conventions.
- `packages/nodra/src/permissions/` — permission behavior.
- `packages/nodra/src/workflow/` — workflow definitions and execution.
- `packages/nodra/src/api/resource.ts` and `packages/nodra/src/api/method.ts` — application-facing resource and method APIs.
- `packages/nodra/src/app/controller-registry.ts` — custom Document controller registration.
- Relevant tests next to the modules being changed.

Not every task requires reading every file in full. Follow the call chain from the public entry point to the actual implementation and its tests. Read callers and consumers before changing a shared contract.

### Source code is authoritative

The repository's architecture documentation may lag behind implementation. In particular, do not copy old examples or assumptions without checking the source.

When documentation and code disagree:

1. Verify the behavior in the current implementation and tests.
2. Determine whether the code is intentional or a defect.
3. Follow the current intended architecture, not an obsolete diagram.
4. Update the relevant documentation when the implementation or architectural contract changes.

Do not invent modules, exports, configuration options, field types, lifecycle hooks, or APIs based only on documentation.

## 3. Current architectural model

Use this as an orientation map, then verify details in source before implementation.

### 3.1 DocType metadata

DocType definitions are loaded from framework and application directories and registered in `DocTypeRegistry`.

- The registry is the runtime lookup point for metadata.
- Metadata must be registered before controllers that depend on it are resolved.
- Field definitions determine which values are persisted as columns and which represent child tables or UI-only fields.
- Schema generation and ORM field handling must agree on the same metadata semantics.
- Do not introduce a second schema definition or a parallel source of truth.

When adding or changing a field type, inspect all affected consumers: schema validation, PostgreSQL type mapping, schema generation, ORM persistence and query handling, child-table behavior, and tests.

### 3.2 Document runtime

`Document` represents one runtime record of a DocType.

It owns document data access, standard fields, change tracking, and overridable controller lifecycle methods. It is not a second persistence engine.

- Keep metadata-aware field handling consistent.
- Preserve dirty-state and previous-value semantics.
- Do not bypass the ORM to persist a Document.
- If lifecycle behavior changes, test insert, update, delete, and any affected submit/cancel/workflow paths.
- Custom business behavior belongs in application controllers, not in the generic base Document.

### 3.3 ORM and persistence

`packages/nodra/src/orm/crud.ts` is the central high-level persistence implementation.

The ORM coordinates database operations with metadata, Document instances, validation, naming, permissions, transactions, child tables, audit logging, and workflow behavior.

- Reuse the ORM's existing operations and helpers instead of implementing a second CRUD path.
- Keep related writes atomic. Use the transaction-scoped ORM passed to `orm.transaction(async (tx) => ...)` for every operation that must commit or roll back together.
- Do not accidentally use the outer ORM/database connection for a write that belongs to the transaction.
- Preserve row-locking and stale-document checks where relevant.
- Respect the configured ORM options, including `childTables`, `validateLinks`, `enforcePermissions`, and `staleCheck`.
- Understand defaults and feature flags before changing behavior.
- Do not silently weaken validation, permission checks, or transaction guarantees to make a test pass.

The Resource API is deliberately thin. It delegates persistence, validation, and lifecycle behavior to the ORM. Do not move ORM responsibilities into `ResourceAPI` or create a competing service layer there.

### 3.4 Database and query builder

The database layer owns PostgreSQL connectivity, parameterized query execution, transactions, and SQL construction.

- Use parameterized values. Never interpolate user-provided values into SQL.
- Validate and safely quote identifiers; SQL parameters cannot substitute table or column identifiers.
- Keep SQL generation separate from execution where the existing design does so.
- Use the existing query builder for supported query construction rather than introducing an unrelated builder.
- Ensure generated SQL is valid PostgreSQL, not merely SQL that happens to work in a different database.
- Consider empty lists, nulls, dates, numeric precision, boolean values, sorting, pagination, and joins when relevant.
- Do not add a new database driver or database abstraction without a concrete requirement and an architectural review.

### 3.5 Schema synchronization and migrations

Schema synchronization derives database structure from registered DocType metadata. The schema generator and migration command have distinct responsibilities.

- Keep schema generation deterministic and testable.
- Understand whether a function generates SQL or executes it before changing it.
- Do not generate destructive schema changes casually. Existing safety behavior, including avoiding automatic column drops, must be preserved unless an explicit migration design replaces it.
- Test new columns, indexes, existing columns, repeated migrations, and failure/rollback behavior where applicable.
- Never edit a production schema manually as a substitute for a proper migration.

### 3.6 Application bootstrap and extension points

`NodraApp` composes the database, metadata registry, controller registry, ORM, Resource API, authentication/session services, and method registry.

- Register metadata before resolving controllers.
- Keep application-specific controllers and methods in the application.
- Use the established controller, method, and workflow extension points.
- Avoid importing application modules into framework internals.
- Avoid package-level circular dependencies and side-effect imports.
- Keep public exports intentional; update `src/index.ts` only when an API is meant to be public.

### 3.7 Other framework capabilities

The package also contains permission, authentication/session, workflow, hooks/events, jobs, files, reports, and CLI functionality.

Before changing one of these areas, trace its integration with the ORM, bootstrap, and public API. Do not assume that a feature described in an old architecture document is fully implemented or wired up. Verify the actual registration and execution path.

## 4. Code organization and responsibility rules

Follow the existing module boundaries.

| Responsibility | Primary location |
| --- | --- |
| DocType schema, field definitions, registry, loading, naming | `src/core/doctype/` |
| Runtime Document and controller base behavior | `src/core/document/` |
| Validation and framework errors | `src/core/validation/`, `src/core/errors.ts` |
| CRUD, transactions at ORM level, filters, audit, workflow integration | `src/orm/` |
| PostgreSQL connection, query builder, schema generation, transactions | `src/database/` |
| Resource and method APIs | `src/api/` |
| App startup and controller registration | `src/app/` |
| Permissions | `src/permissions/` |
| Authentication and sessions | `src/auth/` |
| Workflow execution | `src/workflow/` |
| Hooks and events | `src/hooks/`, `src/events/` |
| Framework CLI | `src/cli/` |

These are responsibility guides, not permission to create a file for every small helper. Add a new module only when it creates a clear, cohesive boundary.

### Avoid these design mistakes

- Duplicate implementations such as a second ORM, second query builder, second schema synchronizer, or alternate CRUD path.
- Splitting one responsibility into confusing `generic` and `specialized` implementations without a real, documented need.
- Adding wrappers that only rename or forward methods without adding meaningful behavior.
- Creating abstractions for hypothetical future requirements.
- Putting business rules for one app in the framework package.
- Making a public API for an internal helper without a clear consumer.
- Large unrelated refactors bundled with a focused bug fix.
- Catching and suppressing errors without a deliberate recovery strategy.
- Using `any`, unsafe casts, or broad optionality to silence type errors instead of fixing the contract.
- Adding dependencies for functionality that can be handled cleanly with existing dependencies and platform APIs.

## 5. TypeScript and implementation standards

- Follow the repository's TypeScript configuration and strictness.
- Prefer explicit, meaningful types at module boundaries.
- Use `unknown` for untrusted values and narrow them before use.
- Avoid `any`; do not use non-null assertions or type casts as shortcuts.
- Use `import type` for type-only dependencies where appropriate.
- Follow the existing ESM import conventions and package export map.
- Keep functions focused and names descriptive.
- Prefer small, readable changes over clever generic machinery.
- Preserve existing naming, formatting, and error conventions in the touched module.
- Do not add comments that merely repeat the code. Explain non-obvious invariants and reasons.
- Do not expose internal implementation details as public API accidentally.

## 6. Metadata, database, and data integrity rules

These rules apply to every persistence-related change:

1. DocType metadata remains authoritative for database-backed fields.
2. Table and column names must come from trusted metadata and existing naming helpers.
3. Values must be passed as SQL parameters.
4. All multi-record or parent/child writes that must succeed together must share one transaction.
5. A failed operation must not leave partial parent, child, audit, or workflow state.
6. Do not change standard field meanings or document status semantics casually.
7. Do not change naming behavior without tests for existing naming rules and generated names.
8. Do not silently discard unknown or invalid data unless that is the documented contract.
9. Preserve date-only values without introducing timezone shifts.
10. Preserve numeric precision for currency and other exact decimal values.
11. Test both fresh schema creation and migration of an existing schema.
12. Treat destructive data or schema changes as explicit migration work, never as incidental cleanup.

For child tables, inspect the full parent/child lifecycle: metadata options, child DocType, ordering/index fields, loading, insert/update/delete, and transaction rollback. Do not assume that enabling child-table support is behaviorally neutral.

## 7. Security and permissions

Security is part of correctness, not optional polish.

- Never concatenate untrusted values into SQL.
- Validate dynamic identifiers against metadata and the existing identifier rules.
- Do not trust client-provided roles, owner fields, document status, or permission context.
- Use the established session context and permission enforcement path.
- Understand whether a permission check is DocType-level, row-level, field-level, or workflow-action-level.
- Do not bypass permissions by switching to Administrator/system context except for an explicitly authorized internal operation such as a controlled migration or seeding path.
- Do not log passwords, API secrets, session tokens, or other credentials.
- Preserve password hashing and token hashing/verification behavior.
- Return useful errors without leaking secrets, SQL credentials, or sensitive internal data.
- Test unauthorized access as well as authorized access when changing security-sensitive code.

A permission-related test must prove that access is denied when it should be denied; a successful happy path alone is insufficient.

## 8. API and compatibility rules

- Treat `packages/nodra/src/index.ts` and `packages/nodra/package.json` exports as public API boundaries.
- Before changing a public type, method signature, field name, configuration option, or export, search all repository consumers.
- Prefer backward-compatible additions when practical.
- If a breaking change is necessary, explain why, identify affected apps, update examples/docs, and provide a migration path.
- Keep Resource API behavior thin and predictable.
- Do not change response or error contracts casually.
- Do not make framework internals depend on a particular frontend, router, UI library, or application.

## 9. Testing and verification

Tests are required for behavior changes. Add or update tests in the module's existing test style.

### Minimum verification

From the repository root, use the package scripts:

```bash
pnpm --filter nodra typecheck
pnpm --filter nodra test
```

If the change affects linted source:

```bash
pnpm --filter nodra lint
```

For broader changes, run the workspace checks:

```bash
pnpm typecheck
pnpm test
pnpm lint
```

Run the relevant application checks as well when changing framework behavior used by an app. For MJB Tea ERP, verify the app's typecheck, tests, and build where available and practical.

### Test the relevant failure modes

Depending on the change, cover:

- Valid and invalid metadata.
- New and existing documents.
- Insert, update, delete, and lifecycle hook order.
- Dirty tracking and stale writes.
- Permission allow and deny cases.
- Link validation and missing targets.
- Parent/child persistence and rollback.
- Transaction commit and rollback.
- Filters, OR filters, joins, aggregates, sorting, grouping, and pagination.
- PostgreSQL booleans, nulls, dates, timestamps, and numeric precision.
- Fresh database creation and repeatable migrations.
- Public API compatibility and application integration.

Do not change or weaken an assertion simply because the implementation currently fails it. Understand whether the test reveals a regression, a faulty assumption, or an obsolete expectation.

### Report verification honestly

In the final summary, list exactly which commands ran and whether each passed. Clearly mark checks not run. Never claim the entire workspace or an application is healthy based only on the Nodra package tests.

## 10. Required workflow for every task

Follow this sequence:

1. **Inspect** — check branch, working tree, recent changes, package scripts, and relevant files.
2. **Understand** — trace the current call path, data flow, module ownership, and tests.
3. **Scope** — state the root cause and the smallest coherent change. Identify compatibility and application impact.
4. **Plan** — for non-trivial work, give a short implementation plan before editing.
5. **Implement** — make focused changes that follow existing conventions. Avoid unrelated cleanup.
6. **Test** — add regression tests and run the relevant checks.
7. **Review** — inspect the diff for accidental API changes, duplicated logic, unsafe SQL, dead code, and unrelated edits.
8. **Document** — update documentation when architecture, public behavior, configuration, or developer workflow changes.
9. **Summarize** — report files changed, behavior changed, tests run, known limitations, and any migration or compatibility impact.

If the task reveals that the current architecture itself is unclear or inconsistent, stop and explain the conflict before creating another competing abstraction.

## 11. Refactoring rules

Refactoring must improve clarity or correctness, not merely move code around.

Before a refactor:

- Identify the existing owner of the responsibility.
- Search for every caller, import, test, and public export.
- Determine whether the code is used by applications outside the framework package.
- Preserve behavior unless the task explicitly requests a behavior change.
- Define the target structure before moving or deleting files.

During a refactor:

- Keep one canonical implementation.
- Move code in coherent steps.
- Update imports and exports together.
- Remove obsolete files only after proving there are no remaining references.
- Avoid compatibility shims unless an actual consumer needs them.
- Do not leave TODOs, dead branches, or duplicate old/new implementations behind.

After a refactor:

- Run tests and typecheck.
- Search for old names and stale imports.
- Review the final directory structure for clear responsibility.
- Verify application consumers.

## 12. Dependency and performance rules

- Avoid new runtime dependencies unless they provide clear value that existing tools cannot provide.
- Check ESM compatibility, Node.js support, license, maintenance, and package size before adding a dependency.
- Avoid N+1 database access in list and relation operations.
- Use indexes that match actual query patterns; do not add speculative indexes indiscriminately.
- Keep pagination bounded and deterministic where the API requires stable ordering.
- Avoid unbounded memory use when processing large datasets.
- Do not introduce caching without defining invalidation and consistency behavior.
- Measure or explain performance-sensitive changes rather than assuming they are faster.

## 13. Documentation and examples

When documenting Nodra:

- Describe behavior that exists in the current code.
- Use imports and APIs that are actually exported or supported by package exports.
- Keep examples consistent with current metadata and runtime types.
- Distinguish implemented features from planned or experimental features.
- Document configuration defaults and feature flags accurately.
- Include migration notes for behavior changes.
- Prefer updating the relevant existing document instead of creating overlapping documentation.

Do not copy the older architecture document's example table prefixes, API signatures, module names, or feature claims without checking the current source.

## 14. Git and change management

- Do not discard user changes or reset a working tree without explicit permission.
- Do not force-push, rewrite shared history, or delete branches without explicit authorization.
- Do not commit unless the user asks for a commit.
- Keep commits focused and use clear messages.
- Do not include generated output, secrets, local environment files, database dumps, or unrelated formatting changes.
- Before committing, inspect `git status` and the complete diff.
- Report the exact branch and commit when a commit is made.

## 15. Definition of done

A task is complete only when:

- The implementation follows the existing Nodra architecture or an explicitly approved architectural change.
- There is one clear owner for each responsibility.
- DocType metadata, ORM behavior, and database schema behavior remain consistent.
- Security, transactions, and data integrity are preserved.
- Relevant regression tests exist and pass.
- Typecheck passes for the affected package.
- Relevant application consumers have been checked.
- Public API and documentation changes are intentional.
- The final diff contains no unrelated changes.
- The final response accurately reports verification and remaining risks.

---

## Quick reminder for code assistants

**Read first. Trace the real implementation. Respect DocType metadata. Reuse the ORM. Keep the framework separate from app business logic. Prefer simple designs. Protect data and permissions. Test regressions. Never claim checks you did not run.**
