/**
 * Message text for a thrown value. `catch` bindings are `unknown` under strict mode, so
 * reading `.message` directly is a type error; a non-Error value would yield `undefined`.
 */
export function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
