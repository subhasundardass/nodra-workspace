# Error handling in Nodra

Nodra uses exceptions for failed operations. Successful calls return their
normal result; failed operations throw an error.

## Which error should I throw?

Use a framework error for a known failure:

```ts
import { ValidationError, PermissionError, NotFoundError, AppError } from "nodra";

if (!input.customer) {
  throw new ValidationError("Customer is required", {
    details: [{ field: "customer", message: "Choose a customer" }],
  });
}
if (!canApprove) throw new PermissionError("You cannot approve this invoice");
if (!invoice) throw new NotFoundError("Sales Invoice", invoiceName);
throw new AppError("The order exceeds the allowed limit", 422, "ORDER_LIMIT_EXCEEDED");
```

Prefer a specific error over `new Error()` for expected validation,
authentication, permission, missing-record, duplicate, or state failures.

## Safe API response

Framework errors expose a stable `code`, human-readable `message`, HTTP
status, optional request ID, and optional field `details`. Branch on `code`,
not message text.

```json
{
  "type": "MandatoryError",
  "code": "MANDATORY_FIELD_MISSING",
  "message": "Sales Invoice: \\"customer\\" is a mandatory field",
  "httpStatus": 400,
  "requestId": "req_abc123",
  "details": [{ "field": "customer", "message": "This field is required" }]
}
```

Use `serializeError(error, requestId)` or `formatMethodError(error, requestId)`
at the HTTP boundary. Unknown exceptions become a generic 500 response.
Source paths, stacks, causes, SQL, and filesystem details are never included.

## Request IDs

Create one request ID at the HTTP boundary and pass it through
`MethodCallInit.requestId`. Nodra validates the supplied value and exposes it
as `ctx.requestId`. If none is supplied, Nodra generates a UUID for that
method call.

Keep the ID outside the method call so the HTTP boundary can return it after
an exception:

```ts
const requestId = createRequestId();
try {
  return await methodRegistry.execute("sales.create", { request, args, requestId });
} catch (error) {
  return reply.status(methodErrorStatus(error)).send(formatMethodError(error, requestId));
}
```

## Developer diagnostics

The optional `logging(logger)` middleware logs the method, user, duration,
request ID, and structured diagnostics. Use `formatErrorDiagnostic(error,
requestId)` with another trusted server-side logger if needed.

Diagnostics may contain source paths, line/column, stack traces, and cause
messages. Never send this object to a browser or API consumer.

Source locations are extracted from V8 stack frames. Enable source maps in
Node.js builds (for example, `node --enable-source-maps`) to map compiled
JavaScript locations back to TypeScript. If no useful frame exists, source
is omitted rather than guessed. A wrapper retains the source of an Nodra
error supplied as its cause. Database driver failures may point to the
framework adapter because the driver stack may not retain the application
call site.

## Database errors

Database failures use `DatabaseError`. The low-level driver exception is
available as `error.cause` for trusted server-side diagnostics. Do not return
cause, SQL text, or stack traces to the browser.

## Handling application errors

```ts
try {
  await app.resource.submit("Sales Invoice", name);
} catch (error) {
  if (error instanceof ValidationError) {
    // Show error.message and map error.details to form fields.
  } else {
    throw error;
  }
}
```

Catch only when the application can recover, add context, or translate the
failure into a specific application error.

## HTTP status guidance

| Status | Meaning |
| --- | --- |
| 400 | Invalid input or document validation |
| 401 | Authentication required or invalid |
| 403 | Authenticated user is not allowed |
| 404 | Resource or document not found |
| 409 | Duplicate record or invalid document state |
| 422 | Application business rule rejected the request |
| 500 | Unexpected framework, database, or application failure |

The consuming HTTP application owns the request lifecycle and final response
envelope. Nodra provides error classification, safe serialization, and
optional structured method diagnostics.
