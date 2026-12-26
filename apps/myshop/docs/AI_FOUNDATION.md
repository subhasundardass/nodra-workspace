# MJB Tea ERP AI Foundation

This is the first implementation stage for AI capabilities in MJB Tea ERP.
All AI-specific code belongs to `apps/myshop`; the Nodra framework is not
modified.

## Initial scope

- Server-only, environment-based AI configuration.
- Provider and model-tier configuration.
- Configurable usage limits.
- A deterministic model-tier selection helper.
- Token-based USD cost estimation using configured model prices.

This stage does not yet send requests to an AI provider, store usage records,
expose an AI endpoint, or add an employee-facing assistant. Those steps require
the provider integration, persistent usage/audit storage, authorization design,
and UI to be implemented and tested separately.

## Configuration

Set these values in the server environment (never in frontend-exposed variables):

- `AI_ENABLED`: enable the AI integration only after provider setup.
- `AI_PROVIDER`: currently `openai` or `disabled`.
- `OPENAI_API_KEY`: secret API key; do not commit it.
- `AI_DEFAULT_MODEL`: routine requests.
- `AI_ADVANCED_MODEL`: analysis requests.
- `AI_COMPLEX_MODEL`: complex requests.
- `AI_MONTHLY_BUDGET_USD`: planned monthly budget in USD.
- `AI_DAILY_REQUESTS_PER_USER`: per-user daily request limit.
- `AI_MAX_INPUT_TOKENS` and `AI_MAX_OUTPUT_TOKENS`: request bounds.

The default is disabled. No AI request can be made by this foundation alone.

## Design rules

1. AI provider calls must happen on the server.
2. Never expose provider credentials to the browser.
3. AI tools must call existing MJB business services; no model-generated SQL.
4. Apply the authenticated user's ERP permissions to every tool invocation.
5. Begin with read-only tools. Require explicit human confirmation for writes.
6. Keep business calculations and transaction rules in existing ERP services.
7. Record provider usage, model, token counts, cost estimate, user, and request
   outcome in persistent audit storage before enabling employee access.
8. Treat configured prices as operational estimates and update them from the
   provider's current pricing before using them for budget enforcement.

## Next stages

1. Add a provider adapter and a server-side connectivity test.
2. Add persistent usage and audit records plus budget enforcement.
3. Add an administrator-only AI Model Manager screen.
4. Add authenticated assistant methods and read-only business tools.
5. Add the employee assistant interface.
6. Test permission boundaries, rate limits, provider failures, and cost limits.

## Not in scope yet

- Autonomous transaction creation or confirmation.
- Direct database access from an AI model.
- Vector database or document RAG.
- Self-hosted models or GPU infrastructure.
- Automatic model pricing assumptions.
