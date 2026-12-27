# MJB Tea ERP AI — Architecture, Development Instructions & Roadmap

> Status: architecture and implementation plan. This document describes the target structure and rules for future work. A path shown under **planned structure** is not implemented until a later task creates it.
>
> Application: `apps/myshop`  
> Dedicated branch: `nodra-ai`  
> Scope: MJB Tea ERP application only. Do not modify the Nodra framework package.

## 1. Purpose

Build a secure, useful AI capability inside MJB Tea ERP so authorised employees can ask questions about operational business data and, in later stages, use carefully controlled AI-assisted workflows.

The AI system is an assistant to the ERP, not a replacement for ERP business logic. PostgreSQL and the existing ERP services remain the source of truth.

Initial goals:

- Give administrators a controlled way to configure the AI provider and model tiers.
- Provide an employee-facing assistant through the existing application.
- Let the assistant answer questions using approved ERP tools.
- Enforce the same user, role, factory and document permissions as normal ERP operations.
- Track requests, tokens, estimated cost, failures and budget usage.
- Keep provider credentials and all provider calls on the server.
- Introduce capabilities incrementally, beginning with read-only questions.

## 2. Non-negotiable project boundaries

1. All MJB-specific AI code stays inside `apps/myshop/`.
2. Do not change or add functionality to `packages/nodra/` for this project.
3. Preserve the existing application architecture: **Resource → Method → Service → ORM**.
4. Do not add a second API architecture or ad-hoc raw `fetch` calls from the frontend.
5. Do not let the model connect to PostgreSQL, execute SQL, or choose arbitrary ORM queries.
6. AI tools must call explicitly approved MJB server methods/services.
7. Existing ERP permissions must be checked for every tool call; never trust a permission decision made by the model or browser.
8. Keep all stock, sale, invoice, payment, accounting and workflow rules in their existing ERP services.
9. Start with read-only tools. Any future write action must have server-side validation and explicit human confirmation.
10. Do not merge this branch into `home`, deploy it, or change another branch unless explicitly requested.

## 3. Current implementation

The following first implementation slice is now present on `nodra-ai`:

| Area | Implemented files | Current scope |
|---|---|---|
| Provider adapter | `src/server/ai/openai.ts` | Server-side OpenAI Responses API call, bounded function-call loop and timeout |
| Configuration | `src/server/ai/config.ts`, `.env.example` | Server environment settings, default-model requirement, optional model tiers, pricing configuration and safe status |
| Usage helper | `src/server/ai/usage.ts` | Token cost estimate and model-tier fallback helper |
| Assistant methods | `src/server/methods/ai-assistant.ts` | Authenticated assistant, administrator status and usage-summary methods |
| Read-only ERP tools | `ai-assistant.ts` | Lot stock balance and available confirmed lots; factory scope is applied |
| Usage persistence | `doctypes/ai-usage-log/` | Persistent success records, token counts and estimated USD cost |
| Employee UI | `src/components/ai/assistant-page.tsx`, `src/routes/dashboard/ai/` | Responsive message interface and assistant route |
| Administrator UI | `src/routes/dashboard/ai/models.tsx`, `usage.tsx` | Configuration status and latest recorded usage |
| Navigation | `src/config/nav-config.ts` | AI Assistant entry |

Important limitations: the Model Manager currently reports server environment configuration; it does not edit provider/model settings or test connectivity. The assistant currently has only two read-only tools. Usage limits are checked against persisted logs, but the monthly budget check is not yet concurrency-safe across multiple application processes. Failed provider calls are not yet fully audited. No automated tests, TypeScript check, lint or build have been run for this implementation slice. Do not enable this for production employee use until the outstanding hardening and verification work is complete.

AI remains disabled by default. Provider credentials remain server-only. No AI-specific changes have been made to `packages/nodra/`, and no merge or deployment has been performed.

## 4. Target folder architecture

Create folders and files only when the corresponding phase is implemented. Avoid empty placeholder files and speculative abstractions.

```text
apps/myshop/
├── docs/
│   ├── AI_FOUNDATION.md
│   └── AI_ARCHITECTURE_AND_DEVELOPMENT_PLAN.md
│
├── doctypes/
│   └── [AI configuration or audit DocTypes only if justified
│       by the existing DocType conventions]
│
└── src/
    ├── routes/
    │   └── dashboard/
    │       └── [AI routes added here using existing route conventions]
    │
    ├── components/
    │   └── ai/
    │       ├── assistant/
    │       └── settings/
    │
    └── server/
        ├── ai/
        │   ├── config.ts
        │   ├── types.ts
        │   ├── usage.ts
        │   ├── openai.ts              # add with provider integration
        │   ├── assistant-service.ts   # add with assistant backend
        │   ├── tool-service.ts        # add with tool dispatch
        │   └── tools/                 # add only as tools are approved
        │       └── stock-tools.ts
        │
        └── methods/
            ├── ai-models.ts           # flat: method discovery uses methods/*.ts
            └── ai-assistant.ts
```

### Folder responsibilities

- `server/ai/openai.ts`: provider-specific integration and response normalisation when Phase 1 is implemented. Keep provider details out of business tools and UI.
- `server/ai/*-service.ts`: focused orchestration modules, introduced only when the corresponding phase needs them.
- `server/ai/tools`: a small allow-list of typed functions the model may request. Tools call existing ERP services; they do not duplicate business rules.
- `server/methods`: authenticated method entry points. Keep these files directly inside this directory: the current method loader matches `methods/*.ts` and does not discover nested method folders.
- `components/ai`: AI-specific UI components. Place pages in the existing dashboard route tree and follow current query, mutation and Resource patterns.
- Persistent AI records: choose the existing DocType or migration convention only when persistence is implemented. Do not create a generic AI document store.

The existing method loader uses `import.meta.glob("./methods/*.ts", { eager: true })`; nested method files will not be discovered. Existing frontend code uses the current TanStack Router dashboard route tree; follow it rather than adding a new `features` architecture. Confirm exact route filenames, DocType names and APIs against the branch when each phase begins. This tree is a guide, not permission to invent framework APIs.

## 5. Runtime architecture

```text
Employee
   |
   v
AI Assistant UI
   |
   v
Existing typed Resource / client method
   |
   v
Authenticated Nodra application method
   |
   +--> Resolve user, roles, session and factory scope
   |
   v
AI Assistant Service
   |
   +--> Validate input and conversation context
   +--> Check user access, rate limits and budget
   +--> Select configured model tier
   |
   v
Provider Adapter (server only)
   |
   v
AI Provider
   |
   +--> Text response
   |
   +--> Optional tool request
           |
           v
       Tool Allow-list / Dispatcher
           |
           v
       Existing MJB business service
           |
           v
       Existing ORM and permission scope
           |
           v
       Tool result returned to provider
   |
   v
Validated assistant response
   |
   +--> Persist usage and audit outcome
   |
   v
Employee
```

### Request lifecycle

1. Authenticate the employee using the existing application session.
2. Resolve the user's identity, roles and factory permissions on the server.
3. Validate message length, context size and request limits.
4. Check AI is enabled and a valid provider/model configuration exists.
5. Check per-user limits and the global monthly budget before making a provider call.
6. Select a model tier using deterministic server-side rules.
7. Send only the minimum necessary context to the provider.
8. If the provider requests a tool, verify that the tool is on the server allow-list and validate every argument.
9. Execute the tool through the existing MJB service and current user's permission scope.
10. Return only the minimum authorised result to the model.
11. Validate and return the final response.
12. Persist request outcome, model, token usage, estimated cost and relevant audit metadata.

Handle provider errors, timeouts, malformed tool arguments, rate limits and budget exhaustion without exposing secrets or internal stack traces.

## 6. Provider and model configuration

The first provider is OpenAI, behind a provider interface so application services are not coupled to one provider's request format.

Configuration must remain server-side. The existing environment variables are the starting point:

- `AI_ENABLED`
- `AI_PROVIDER`
- `OPENAI_API_KEY`
- `AI_DEFAULT_MODEL`
- `AI_ADVANCED_MODEL`
- `AI_COMPLEX_MODEL`
- `AI_MONTHLY_BUDGET_USD`
- `AI_DAILY_REQUESTS_PER_USER`
- `AI_MAX_INPUT_TOKENS`
- `AI_MAX_OUTPUT_TOKENS`

Rules:

- Never commit an API key or place it in a `VITE_` variable, browser bundle, URL, log or client response.
- Never hard-code a model identifier as if it were permanently available. Model IDs must be configurable and validated against current provider documentation.
- Never hard-code token prices. Keep pricing data configurable with an official source and effective date; verify current official provider pricing before using it for estimates or budget controls.
- Cost estimation is not a billing guarantee. Reconcile estimates with provider-reported usage whenever available.
- Every pricing entry used for estimates must record its source URL/reference and effective date; refresh it when provider pricing changes.
- The Model Manager must show whether configuration is present without ever returning the secret itself.
- The initial configuration reader currently falls back to defaults for invalid numeric environment values. Before production use, make invalid values observable and fail closed; do not silently disguise a malformed budget or limit as a valid default.
- The current `modelsConfigured` status requires all three tiers. Change it before Phase 1 so the required default tier is distinguished from optional advanced and complex tiers.
- Do not allow an ordinary employee to change provider credentials, global models or budget limits.

## 7. AI tool design and safety

Tools are explicit, typed capabilities, not general database access.

Each tool definition must document:

- Stable tool name and plain-language purpose.
- Strict input schema, limits and allowed values.
- Whether the tool is read-only or performs a write.
- The existing MJB service it calls.
- Required permission and factory/document scope.
- Output fields returned to the model.
- Tests for authorised, unauthorised, invalid and boundary cases.

### Initial read-only tool candidates

Implement only after inspecting the actual service and permission implementation:

1. Stock availability by permitted factory/location and relevant filters.
2. Lot details and lot status for records the employee can access.
3. Sales summaries and sale-book information within the employee's access.
4. Buyer outstanding/collection summaries only for users already permitted to view those records.
5. Operational report summaries based on existing report services.

These are candidates, not confirmation that every employee may access them. Each tool must enforce the same scope as its equivalent ERP screen or report.

### Write actions

Do not implement autonomous writes in the initial release.

If write actions are approved later:

- Require a clear confirmation screen describing the exact document/action and values.
- Re-check permissions, current document state and business rules immediately before execution.
- Use existing ERP services and lifecycle methods.
- Use transaction and duplicate-submission protections where appropriate.
- Record who requested, who confirmed, what was executed and the outcome.
- Never allow the model to confirm its own proposed action.

## 8. Persistence, audit and cost control

Before enabling employee access, persist enough information to audit and control usage.

Minimum usage record:

- User and request identifier.
- Timestamp and request outcome.
- Provider and model identifier.
- Input, output and total token counts when available.
- Estimated cost and currency.
- Latency and error category.
- Tool names invoked and whether they succeeded.
- Budget/rate-limit decision.

Do not store API keys, full sensitive prompts, or unnecessary personal/business data in usage logs. Define retention and access permissions before storing conversation history.

Budget controls should include:

- Per-user daily request limit.
- Maximum input and output token limits.
- Global monthly budget with a safety margin.
- Provider timeout and retry limits.
- Maximum tool-call count per request.
- Model tier selection based on task complexity.
- Admin-visible usage totals and budget warnings.

A budget check must be concurrency-safe. A simple in-memory counter is not sufficient for production enforcement across multiple app processes.

## 9. Development instructions for every contributor

Before implementation:

1. Read `apps/myshop/AGENTS.md` and this document.
2. Confirm the current branch is `nodra-ai`; do not work on `home` by mistake.
3. Inspect actual routes, Resources, methods, services, DocTypes, permissions and tests relevant to the task.
4. Inspect framework source only to understand an existing Nodra contract. Do not modify `packages/nodra/`.
5. Trace the data flow and identify the existing business service that owns the rule.
6. Keep the change limited to the current roadmap phase. Ask one focused question if a business rule or permission is unclear.

Implementation rules:

- Follow **Resource → Method → Service → ORM**.
- Frontend calls use existing typed Resource/client conventions; no raw application API fetch.
- Method entry points authenticate and validate input; service layer owns orchestration.
- Business rules remain in existing MJB services. Do not duplicate stock, invoice, payment or accounting calculations in AI code.
- Use strict TypeScript types and runtime validation for untrusted model arguments.
- Use the existing ORM and permission context. No model-generated SQL and no direct database connection from provider/tool code.
- Keep provider request/response mapping inside the provider adapter.
- Keep tools small, explicit and independently testable.
- Reuse existing UI primitives and design tokens. Do not redesign unrelated ERP screens.
- Do not add dependencies unless the existing stack cannot meet a documented requirement.
- Do not add abstractions for hypothetical future providers or tools; add only the small interface required by the current integration.
- Never log secrets, session tokens, full sensitive records or raw provider payloads without a reviewed data-minimisation reason.

Before committing:

1. Run focused tests for changed code.
2. Run the app TypeScript check and lint where available.
3. Run the application build for route, UI, metadata or bundling changes.
4. Test permission denial, factory scoping, invalid tool input, provider failure, rate limit and budget limit as applicable.
5. Review the diff for unrelated changes and secrets.
6. State exactly which checks ran and which did not.
7. Commit to `nodra-ai` only. Do not merge or deploy.

## 10. Phased development roadmap

### Phase 0 — Foundation and architecture
**Status: foundation and first implementation slice committed; verification and hardening remain pending.**

- [x] Create the dedicated `nodra-ai` branch from `home`.
- [x] Add AI configuration, shared types and model/cost helper foundation.
- [x] Keep AI disabled by default and keep secrets server-side.
- [x] Document the architecture and contributor rules.
- [x] Add server-side OpenAI Responses API adapter and safe configuration status.
- [x] Distinguish the required default model from optional advanced/complex tiers.
- [x] Make invalid positive numeric environment values observable instead of silently falling back.
- [ ] Run TypeScript, lint and build checks.

**Exit criteria:** foundation passes application checks; required and optional model tiers are reported accurately; invalid limits fail safely; no provider call is possible while disabled.

### Phase 1 — AI Model Manager and provider connection
**Status: partially implemented. Provider requests, an administrator status page and a server-side connectivity test exist; editable settings remain outstanding.**

- Build an administrator-only Model Manager using the existing ERP settings/navigation patterns.
- Show provider configuration status, configured model tiers, limits and budget settings.
- Provide a server-side connectivity test with safe success/failure feedback.
- Implement the OpenAI provider adapter behind a small provider contract.
- Validate configured model IDs and request limits.
- Keep the feature disabled until an administrator enables it.

**Exit criteria:** authorised administrators can configure/test the provider; employees cannot see secrets or change global settings; provider errors are handled safely.

### Phase 2 — Usage persistence and budget enforcement
**Status: partially implemented. Usage DocType, success/failure records, estimated-cost reporting and pricing provenance checks exist; detailed failure categorisation and concurrency-safe budget reservations remain outstanding.**

- Choose the appropriate existing persistence pattern after inspecting DocType and migration conventions.
- Define pricing metadata (source and effective date) alongside each model's rates before cost reporting is enabled.
- Add durable usage/audit records and access restrictions.
- Capture provider-reported token usage and cost estimates.
- Enforce daily user limits, monthly global budget and concurrency-safe reservation/accounting.
- Add an admin usage summary and budget warning.

**Exit criteria:** usage is auditable; concurrent requests cannot bypass budget controls; limits are tested.

### Phase 3 — Assistant backend and read-only tools
**Status: partially implemented. Authenticated read-only lot/stock tools exist; broader validation, tests and further tools remain outstanding.**

- Add authenticated assistant methods through the existing method registry.
- Add server-side request validation and conversation context limits.
- Implement a strict tool allow-list and dispatcher.
- Start with one low-risk, read-only tool (prefer a stock/lot query after permission review).
- Reuse existing ERP services and user permission scope.
- Add tool-call limits, timeouts and structured error handling.

**Exit criteria:** assistant answers a narrow operational question using authorised data; cross-factory and cross-role access tests pass; no SQL or write tool is available.

### Phase 4 — Employee assistant interface
**Status: initial interface and route implemented; retry/history/accessibility/mobile verification remain outstanding.**

- Add an AI Assistant route and responsive interface following existing ERP design.
- Support message submission, loading, error, retry and conversation display.
- Clearly label AI-generated answers and data timestamps where relevant.
- Show when a question cannot be answered because access is restricted.
- Avoid exposing internal tool payloads or secrets.

**Exit criteria:** employees can use the assistant; mobile and desktop layouts work; the UI respects user permissions.

### Phase 5 — Expand approved ERP tools

Add tools gradually, one business area at a time:

1. Lot and stock.
2. Tea testing and offer sheets.
3. Sale book and dispatch.
4. Sales invoices and buyer operations.
5. Accounts and collections, only after permission and data-sensitivity review.
6. Operational reports.

For every tool, document the service used, permission scope, output minimisation and tests before enabling it.

**Exit criteria:** each tool is individually reviewed, tested and enabled for the correct roles.

### Phase 6 — Human-confirmed workflow assistance

Only after read-only usage is stable:

- Identify a specific high-value workflow with the business owner.
- Let AI prepare a proposal, not commit a transaction.
- Display the exact proposed changes and their impact.
- Require explicit employee confirmation.
- Revalidate server-side and execute through the existing ERP service.
- Audit proposal, confirmation and execution.

**Exit criteria:** no action can be committed by model output alone; workflow and stock/accounting invariants remain intact.

### Phase 7 — Operational hardening

- Review provider data handling and retention settings.
- Define prompt/conversation retention and deletion rules.
- Add monitoring for latency, provider errors, tool failures and unusual usage.
- Test rate limits, concurrency, retries, timeouts and provider outages.
- Review access controls and audit permissions.
- Document backup/restore requirements for AI usage records.
- Reassess current model options and official pricing periodically.

**Exit criteria:** the feature is supportable in production with documented operational ownership and recovery procedures.

## 11. First release acceptance criteria

The first employee release is not complete until all are true:

- AI can be disabled globally without code changes.
- Provider credentials remain server-only.
- Only authorised administrators can configure provider/model settings.
- Every assistant request is authenticated and rate-limited.
- Every tool call is allow-listed, validated and permission-scoped.
- No model-generated SQL or direct database access exists.
- Initial tools are read-only.
- Usage and estimated cost are persisted.
- Global and per-user limits are enforced under concurrent requests.
- Provider errors do not expose secrets or internal details.
- Existing ERP workflows, permissions and stock/accounting rules remain unchanged.
- TypeScript, lint, relevant tests and build checks pass.

## 12. Decisions to make when implementation reaches them

Do not make these decisions prematurely. Inspect the current application and choose the simplest compatible option when the relevant phase starts:

- Whether AI settings belong in environment variables, an administrator-controlled DocType, or a combination (secrets must remain in secure server configuration).
- Whether usage records should be a DocType or a narrowly scoped application table, following existing migration conventions.
- How much conversation history to persist and for how long.
- Which exact OpenAI model IDs and pricing apply at implementation time.
- Which employee roles receive access to each tool.
- Which operational question should be the first read-only assistant use case.

---

**Guiding principle:** AI may interpret a question and request an approved capability. MJB Tea ERP remains responsible for identity, permissions, business rules, calculations, transactions and the final source of truth.
