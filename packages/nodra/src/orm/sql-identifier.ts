const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** Check whether a value is a safe PostgreSQL identifier. */
export function isValidFieldIdentifier(name: string): boolean {
  return IDENTIFIER.test(name);
}

/** Validate and quote a metadata field identifier for PostgreSQL SQL. */
export function quoteFieldIdentifier(name: string): string {
  if (!isValidFieldIdentifier(name)) {
    throw new Error(`Invalid field name: ${name}`);
  }
  return /[A-Z]/.test(name) ? name : `"${name}"`;
}
