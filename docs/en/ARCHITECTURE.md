# Nodra Framework Architecture

## Overview

Nodra is a TypeScript framework for building metadata-driven business applications on PostgreSQL. Its central abstraction is the **DocType**: a JSON definition describes a record type and its fields, and the runtime uses that definition for document creation, validation, queries, permissions, and schema management.

The repository is a pnpm workspace. `packages/nodra` contains the framework, while `apps/myshop` is a consuming application. The framework does not provide an HTTP server of its own: the application owns its web framework and routes, and calls Nodra through its app instance, resource API, and registered methods.

## Runtime at a glance

```text
Application bootstrap
  ├─ Load configuration and connect PostgreSQL
  ├─ Load framework + application DocTypes and extensions
  ├─ Register metadata and application controllers
  └─ Register framework + application methods
          │
Application route / server function
          ├─ app.resource ──> ORM ──> PostgreSQL
          └─ app.methods  ──> registered method handler
                                │
                Document + metadata + validation
                permissions + hooks/workflow + audit
```

`NodraApp.create()` constructs the process-level services. `createGetNodra()` wraps startup in a cached promise so callers share one app instance; a failed initialization can be retried on a later call. In `apps/myshop`, `src/server/nodra-app.ts` discovers controller, method, and workflow-hook modules with the application bundler's `import.meta.glob()` and passes them into this bootstrap.

## Main concepts

### DocType metadata

DocTypes are JSON files under an application's `doctypes/` directory. Framework DocTypes are shipped under `packages/nodra/doctypes/`. The loader recursively reads JSON, parses and validates definitions, injects standard fields, and supports extension files that add fields to an existing DocType. The registry stores definitions in memory and provides lookup and relationship queries.

A definition includes its name and module, field definitions, naming rule, and optional behavior such as permissions, child/single/virtual flags, workflow configuration, composite `unique_constraints`, and presentation metadata. A composite unique constraint declares two or more required, database-backed fields whose combination must be unique; PostgreSQL enforces it through a generated unique index. Individual fields can continue to use `unique: true` for global uniqueness. Fields cover common data types such as `Data`, `Int`, `Currency`, `Date`, `Check`, `Select`, `Link`, `DynamicLink`, `Table`, `JSON`, and attachment fields. The accepted shape and defaults are defined in `src/core/doctype/schema.ts`; consult it when changing the metadata contract.

### Documents and controllers

A `Document` is the runtime representation of one DocType record. It stores standard fields and custom field values, tracks changes against a clean snapshot, and exposes lifecycle methods such as `beforeValidate`, `validate`, `beforeSave`, `afterSave`, `beforeInsert`, `afterInsert`, `beforeDelete`, `afterDelete`, and `onChange`.

An application can provide a `Document` subclass for a DocType. `DocTypeControllerRegistry` resolves these classes, and the ORM's document factory creates the registered controller where applicable. This lets business rules participate in the same persistence lifecycle as ordinary documents.

### Application services

`NodraApp` owns and exposes the principal runtime services:

- `db`: PostgreSQL connection pool.
- `registry` and `controllers`: loaded metadata and controller classes.
- `orm`: document persistence, query, transaction, permission, validation, and workflow operations.
- `resource`: a thin CRUD facade that delegates to the ORM.
- `methods`: registry for callable framework and application methods.
- `auth` and `sessions`: authentication service and session storage/management.
- `logger`: configured structured logger.

Application HTTP routes are outside this package. For example, MyShop uses its TanStack application routes and server code to call Nodra. `src/api/method.ts` supplies method definitions and middleware helpers; it is not a Fastify server or an automatically mounted REST router. `src/api/client.ts` and `src/client.ts` provide client-side API helpers.

## Data and request flow

For a typical create operation:

1. An application route or server method obtains the app instance and, when appropriate, establishes a user session context.
2. It calls `app.resource.create(doctype, data)` or an ORM operation.
3. Resource verifies the DocType exists and creates the appropriate document/controller.
4. ORM applies its configured checks and lifecycle, then writes through the PostgreSQL database layer. Depending on options and the operation, this can include validation, permissions, link checks, child-table handling, workflow hooks, stale-document checks, transactions, and audit records.
5. The saved document is returned to the application, which shapes the HTTP response.

The resource API deliberately stays thin. Business persistence behavior belongs in the ORM and document controllers rather than a second resource service layer. Session identity is made available to ORM code with `AsyncLocalStorage` through `runWithSession()` / `app.withSession()`. Permission enforcement, link validation, and child-table persistence are controlled by ORM options; their defaults are not all enabled. `NodraApp` derives several defaults from environment flags (`NODRA_ENFORCE_PERMISSIONS`, `NODRA_CHILD_TABLES`, `NODRA_VALIDATE_LINKS`, and `NODRA_STALE_CHECK`).

The ORM supports explicit transaction scopes. Calls made through the transaction-scoped ORM share a database transaction and roll back together on error. Workflow transitions lock and reload the current row before applying and persisting a transition.

## Database and schema management

`src/database/connection.ts` wraps the `pg` driver and pool. `transaction.ts` provides transaction handling, `query-builder.ts` builds queries, and `schema-sync.ts` generates table, index, and additive column SQL from DocType metadata. Schema generation and schema migration are separate concerns: the CLI migration implementation (`src/cli/migrate.ts`) loads DocTypes, inspects the database, and executes the generated changes. Schema sync does not run automatically as part of `NodraApp.create()`. Composite unique indexes are created idempotently by the migrator. Removing an existing uniqueness rule is deliberately not inferred from metadata: use an explicit, reviewed SQL migration to remove the legacy constraint/index, after checking existing data. For the Lots factory-scoped uniqueness change, run `apps/myshop/migrations/20261226_lots_factory_unique.sql` against the application database first, then run the normal MyShop `migrate` CLI command so Nodra creates the composite index.

The ORM in `src/orm/crud.ts` is the primary persistence layer. It provides document CRUD and list/query operations, query filters, naming, transaction support, and optional handling for features such as child tables and permissions. Advanced filters and field selections are also supported through the ORM and `src/api/advanced-query.ts`.

## Supporting subsystems

- **Authentication (`src/auth/`)**: auth service, password helpers, API-key support, session manager, and memory/Redis-backed session stores. The app bootstrap currently constructs a Redis session store from configuration.
- **Permissions (`src/permissions/`)**: DocType and row permission checks, field permission helpers, and permission audit support. ORM enforcement is option-controlled.
- **Workflows (`src/workflow/`, `src/orm/workflow-hooks.ts`)**: workflow definitions, transition execution, and application-provided action hooks integrated with ORM transitions.
- **Hooks and events (`src/hooks/`, `src/events/`)**: registries and typed event utilities for extension points.
- **Jobs (`src/jobs/`)**: PostgreSQL-backed job queue, worker, scheduler, and cron parsing utilities. These are exported building blocks; app bootstrap does not start a worker automatically.
- **Files (`src/files/`)**: file storage interfaces, local storage implementation, and validation helpers.
- **Reports (`src/reports/`)**: query/script report execution, registration, and formatting.
- **PDF (`src/pdf/`)**: PDF layout, tables, headers, footers, and formatting utilities.
- **CLI (`src/cli/`)**: app scaffolding and operational commands, including migration, DocType/method/server-function creation, console, and admin reset.

These are framework modules, not all automatic middleware or background processes. Applications decide where and when to invoke them.

## Source layout

```text
packages/nodra/
├── doctypes/core/             # Built-in framework DocType JSON definitions
└── src/
    ├── api/                   # Resource CRUD, callable methods, query/client helpers
    ├── app/                   # NodraApp bootstrap, app/controller/method registration
    ├── auth/                  # Authentication, users, API keys, sessions
    ├── core/
    │   ├── doctype/           # Metadata schema, loader, registry, naming, field types
    │   ├── document/          # Document runtime and lifecycle
    │   └── validation/        # Metadata/document validation
    ├── database/              # PostgreSQL connection, query builder, transactions, schema sync
    ├── events/                # Typed event emitter
    ├── files/                 # Storage and file validation
    ├── hooks/                 # Hook registry and hook types
    ├── jobs/                  # Queue, scheduler, worker, cron utilities
    ├── methods/               # Built-in method registration
    ├── orm/                   # CRUD, audit logging, workflow integration
    ├── pdf/                   # PDF generation helpers
    ├── permissions/           # Document, row, and field permission utilities
    ├── reports/               # Report registry, executors, formatters
    ├── utils/                 # Shared logging utilities
    └── workflow/              # Workflow definitions and execution

apps/myshop/
├── doctypes/                  # Application DocType definitions and controllers
└── src/
    ├── routes/                # Application pages and API routes
    ├── server/                # Nodra bootstrap, methods, hooks, and services
    ├── features/              # Business feature modules
    ├── components/            # Shared UI
    └── lib/, hooks/, styles/  # Application support code
```

The CLI starter template under `packages/nodra/src/cli/templates/app/` is a scaffold, not part of the framework runtime.

## Architectural boundaries and current implementation notes

- Nodra uses Node.js, TypeScript, PostgreSQL, and `pg`. The current package does not depend on Fastify and does not implement a framework-owned HTTP server.
- DocType metadata is loaded and registered at app startup, while database schema changes are run explicitly through migration tooling.
- The source tree and public API are authoritative for implemented behavior. Older design notes or examples may refer to modules that have since moved or are not implemented; for example, real-time WebSocket support is explicitly not ported in `src/index.ts`.
- Some subsystems are optional libraries/building blocks. Registering a job worker, enabling permission enforcement, or enabling child-table persistence is an application/runtime configuration decision.

## Key files for further reading

- `src/app/nodra-app.ts` — application bootstrap and service composition.
- `src/core/doctype/loader.ts` and `schema.ts` — metadata loading and validation.
- `src/core/document/document.ts` — document state, fields, and lifecycle hooks.
- `src/orm/crud.ts` — persistence and ORM behavior.
- `src/api/resource.ts` — thin CRUD facade.
- `src/database/schema-sync.ts` and `src/cli/migrate.ts` — schema SQL generation and migration execution.
- `apps/myshop/src/server/nodra-app.ts` — example framework integration in the workspace app.
