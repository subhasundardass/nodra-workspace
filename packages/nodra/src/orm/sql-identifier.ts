const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** Validate and quote a metadata field identifier for PostgreSQL SQL. */
export function quoteFieldIdentifier(name: string): string {
  if (!IDENTIFIER.test(name)) {
    throw new Error(`Invalid field name: ${name}`);
  }
  return /[A-Z]/.test(name) ? name : `"${name}"`;
}
