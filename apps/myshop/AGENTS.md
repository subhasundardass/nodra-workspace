# MJB Tea ERP — Agent Instructions

These instructions apply to all work under `apps/myshop/`. Read and follow them before building a feature, fixing a bug, changing a DocType, or modifying the UI.

## 1. Project context and priorities

- This is the MJB Tea ERP application built on the Nodra framework (Node.js, TypeScript, PostgreSQL).
- Treat the existing application and its business workflows as production-sensitive. A feature is not complete if it breaks an existing workflow, saved data, permissions, reports, or user experience.
- Keep changes focused and maintainable. Prefer the smallest complete solution over new abstractions, speculative flexibility, or broad refactoring.
- Do not introduce unrelated changes while implementing a requested feature.
- Do not use the term or assumptions of another framework as a substitute for understanding Nodra's actual implementation. The source code in this repository is authoritative.

## 2. Required discovery before coding

Before changing code:

1. Inspect the relevant DocType metadata, form, list, route, API/method, service, hooks, and tests.
2. Trace the complete data flow from the UI through the Nodra runtime to persistence.
3. Read the relevant implementation in `packages/nodra/` when framework behavior is involved. Do not guess framework APIs.
4. Check existing patterns in nearby Tea ERP features and reuse them when appropriate.
5. Identify affected workflows, reports, stock calculations, permissions, and existing records.
6. Check the current branch and working tree. Do not switch branches, overwrite user changes, or commit to a different branch without an explicit instruction.

If requirements or business rules are unclear, ask one focused question rather than inventing behavior.

## 3. Architecture and coding boundaries

- Follow the established application flow: **Resource → Method → Service → ORM**.
- Keep UI components responsible for presentation and user interaction. Put business rules in the appropriate server-side service/method layer.
- Use Nodra's Resource and Method mechanisms and existing typed client abstractions. Do not add ad-hoc raw `fetch` calls for application APIs.
- Use the Nodra ORM/repository layer for database access. Do not introduce raw SQL where the ORM supports the operation. If SQL is genuinely required, keep it parameterized, narrowly scoped, and consistent with existing database abstractions.
- Keep framework code in `packages/nodra/` and Tea ERP-specific behavior in `apps/myshop/`. Do not move application rules into the framework.
- Avoid duplicate validation, duplicate persistence paths, unnecessary wrappers, and parallel abstractions.
- Use strict TypeScript types. Avoid `any`, unsafe casts, non-null assertions, and untyped payloads unless there is a documented, unavoidable reason.
- Follow existing naming, file organization, import aliases, formatting, and error-handling conventions.

## 4. DocTypes and metadata

- DocType metadata is the source of truth for fields, field types, labels, required/read-only behavior, links, defaults, naming, permissions, and workflows.
- When adding or changing a field, update the relevant DocType JSON and every affected UI, server-side validation, serialization, report, and test path.
- Use the correct Nodra field type. Do not create UI-only fields for data that must persist.
- Link fields must reference a real DocType and use the established LinkField/data-loading pattern.
- Respect child-table metadata and existing parent/child persistence behavior.
- Consider existing database records and migration/backward-compatibility implications before changing field types, names, required status, or defaults.
- Do not rename or remove a persisted field casually. If a schema change is needed, provide a safe migration path and preserve existing values.
- Do not hardcode metadata-derived labels, options, or permissions in multiple places when the framework already exposes them.

## 5. Tea business workflow and stock safety

Understand the existing flow before changing any related feature:

**Lot Registration → Tea Testing → Offer Sheet → Sale Book → Dispatch → Sales Invoice**

Important existing rules to preserve unless the user explicitly changes the business requirement:

- Lot Registration creates the incoming lot record. Lot workflow states include Draft, Confirmed, and Cancelled; respect the configured workflow and document status values.
- Tea Testing, Offer Sheet, Sale Book, Dispatch, and Sales Invoice are separate business stages. Do not treat one document as a substitute for another.
- Offer Sheet broker types currently include PRIVATE, TATA, HUL, and AUCTION. Do not assume that an Auction Management workflow exists merely because an offer sheet or broker type contains AUCTION.
- Dispatch does not itself change stock.
- Stock movement and availability must follow the existing lot registration, transfer, confirmation, and invoice rules. In particular, preserve the existing distinction between factory stock and warehouse stock.
- Sale validation must continue to enforce the established lot status, available quantity, and stock-location rules.
- Never silently allow negative stock, overselling, duplicate stock movement, or inconsistent bag/kg totals.
- Keep bag counts, net KG per bag, total quantity, and derived quantities consistent. Use the established calculation and rounding rules.
- When changing a stock-related method, inspect all callers and downstream documents, not only the screen being edited.
- Do not invent accounting or financial-management behavior. Existing payment and buyer-outstanding features are operational business records; preserve their established semantics.

Any change affecting stock, transfers, testing results, sale allocation, dispatch, invoices, payments, or buyer balances requires explicit validation of the relevant business invariants and regression tests.

## 6. Validation, permissions, and security

- Validate business-critical input on the server. UI validation improves usability but is not a security boundary.
- Enforce DocType permissions and role/workflow restrictions through Nodra's established mechanisms. Never rely only on hiding a button or menu item.
- Do not bypass authentication, authorization, workflow transitions, or document lifecycle hooks for convenience.
- Use transactions for multi-step operations that must succeed or fail together.
- Prevent duplicate submissions and duplicate side effects where the operation may be retried.
- Treat user-provided values as untrusted. Use parameterized ORM/query APIs and validate Link references.
- Do not expose secrets, credentials, internal errors, or sensitive records in logs or client responses.
- Preserve audit fields and document lifecycle behavior. Do not directly mutate submitted/cancelled documents outside the supported lifecycle.

## 7. UI and interaction standards

The Tea ERP uses a compact, consistent ERP interface. Follow the existing global design tokens and shared components rather than styling each feature independently.

- Reuse shared UI primitives for buttons, inputs, selects, labels, cards, dialogs, tabs, tables, and fields.
- Keep button and standard input heights aligned at **32px** unless a shared size variant or an established special control requires otherwise.
- Use the global typography, spacing, radius, border, and color tokens in `src/styles/`. Do not introduce arbitrary one-off values when a design token exists.
- Keep labels, helper text, controls, tables, toolbar actions, and sidebar navigation visually consistent.
- Prefer compact spacing and clear text contrast suitable for a data-dense ERP. Avoid oversized headings, excessive padding, heavy shadows, prominent borders, and unnecessary rounded surfaces.
- Preserve light/dark mode and the existing theme system. Do not add another theme or hardcode colors that break theme variants.
- Forms should align fields consistently and use responsive grids. A requested two-column field must span the intended columns without breaking the layout at smaller widths.
- Use the correct control for the data: single-line text uses an input; genuinely long notes use a textarea. Do not use a textarea when a single-line field is requested.
- Keep number and currency values aligned consistently with existing components. Preserve keyboard access, labels, focus states, disabled states, and validation feedback.
- Test responsive behavior at desktop, tablet, and narrow mobile widths. Toolbars and actions must wrap or stack cleanly rather than overflow or become misaligned.
- Do not change unrelated screens or global styling while implementing a feature-specific request.

## 8. Reports and data correctness

- Reports must use authoritative persisted data and existing business rules, not UI-derived approximations.
- Clearly distinguish factory stock, warehouse stock, sold quantity, dispatched quantity, and available quantity.
- Avoid double-counting documents across workflow stages.
- Respect filters, date boundaries, company/factory scope, permissions, and cancelled/draft document handling.
- Use decimal-safe calculations for weights, rates, and monetary values. Do not introduce floating-point rounding changes without checking existing conventions.
- For totals and summaries, verify that detail rows reconcile with aggregate values.

## 9. Testing and verification

Before considering a change complete:

1. Run the most relevant tests for the modified feature and add regression tests for changed business rules.
2. Run TypeScript checking for the affected package/application.
3. Run the application build when UI, routing, metadata generation, or bundling is affected.
4. Manually verify the affected screen and its key interactions when a browser/runtime is available.
5. Check desktop, tablet, and mobile layouts for UI changes.
6. Inspect the final diff for unrelated edits, accidental generated files, secrets, and debugging code.

Useful workspace checks (confirm the current package scripts before running):

- `pnpm --filter myshop typecheck`
- `pnpm --filter myshop lint`
- `pnpm --filter myshop build`
- `pnpm --filter '*' test` (where workspace test scripts are available)

For server/business logic, verify at minimum: valid input, invalid input, permission denial, workflow-invalid transition, duplicate/retry behavior, and transaction rollback where applicable.

Never claim a test, build, browser check, or manual verification passed unless it was actually run. If a check cannot be run, state that clearly and list what remains unverified.

## 10. Git and delivery

- Work only on the branch requested by the user or the clearly established task branch. Confirm the branch before committing.
- Keep commits focused and use a clear conventional commit message, for example:
  - `feat(myshop): add lot transfer workflow`
  - `fix(myshop): prevent duplicate stock deduction`
  - `style(myshop): align lot form controls`
- Do not force-push, reset, discard user changes, or rewrite shared history without explicit approval.
- Do not merge branches or deploy unless explicitly requested.
- Summarize what changed, affected files/workflows, commit and branch (if committed), checks actually run, and any remaining risks.

## 11. Definition of done

A Tea ERP change is complete only when:

- The requested behavior is implemented without unrelated scope expansion.
- DocType metadata, UI, server-side logic, and persistence agree.
- Permissions, workflow transitions, lifecycle behavior, and data integrity are preserved.
- Existing Tea ERP workflows and stock rules remain intact.
- Relevant tests and checks have been run, or unrun checks are explicitly disclosed.
- UI changes follow the shared design system and work responsively.
- The final summary accurately states the branch, commit, validation results, and known limitations.
