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

## Error response

Framework errors expose a stable `code`, human-readable `message`, HTTP
status, and optional field `details`. Application logic should branch on
`code`, not parse message text.

Example:

```json
{
  "type": "MandatoryError",
  "code": "MANDATORY_FIELD_MISSING",
  "message": "Sales Invoice: \"customer\" is a mandatory field",
  "httpStatus": 400,
  "details": [{ "field": "customer", "message": "This field is required" }]
}
```

Use `serializeError(error)` when building a transport response. Known Nodra
errors keep their public message. Unknown exceptions become a generic 500
response so SQL, filesystem, credential, and stack details are not sent to
clients. Keep the original exception in server-side logs.

## Database errors

Database failures use `DatabaseError`. The low-level driver exception is
available as `error.cause` for server-side diagnostics. Do not return
`cause`, SQL text, or stack traces to the browser.

## Handling application errors

```ts
try {
  await app.resource.submit("Sales Invoice", name);
} catch (error) {
  if (error instanceof ValidationError) {
    // Show error.message and map error.details to form fields.
  } else {
    throw error; // Let the API boundary format unexpected failures.
  }
}
```

Catch only when the application can recover, add context, or translate the
failure into a specific application error. Do not silently discard errors.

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

The consuming HTTP application owns the final response envelope and logging.
Nodra provides error classification and safe serialization.
