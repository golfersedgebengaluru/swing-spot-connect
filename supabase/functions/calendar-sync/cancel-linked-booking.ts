/** Financial errors use HTTP 200 in this app, so both outcomes must be checked. */
export async function linkedCancellationResult(response: Response): Promise<Record<string, unknown>> {
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.error) throw new Error(result.error || "Failed to cancel linked booking");
  return result;
}