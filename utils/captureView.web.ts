/** Web never uses view-shot — canvas PNG is built in billPdf instead. */
export async function captureRef(
  _ref: unknown,
  _options?: Record<string, unknown>
): Promise<string> {
  throw new Error('CAPTURE_UNSUPPORTED');
}
