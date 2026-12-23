/**
 * Default entry for TypeScript module resolution.
 * Metro still picks `.native` / `.web` at runtime.
 */
export async function captureRef(
  _ref: unknown,
  _options?: Record<string, unknown>
): Promise<string> {
  throw new Error('CAPTURE_UNSUPPORTED');
}
