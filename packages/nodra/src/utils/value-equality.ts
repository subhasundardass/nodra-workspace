/**
 * Compare field values using the same semantics used when checking persisted
 * document changes. JSON comparison covers plain objects and arrays.
 */
export function areValuesEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (left === undefined || right === undefined) return false;

  try {
    return JSON.stringify(left) === JSON.stringify(right);
  } catch {
    return false;
  }
}
