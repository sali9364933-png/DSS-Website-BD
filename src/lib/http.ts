export async function parseJsonResponse<T>(resp: Response): Promise<T | null> {
  const text = await resp.text().catch(() => '');
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

function formatStatusFallback(status: number, fallbackMessage: string): string {
  if (status === 404) {
    return 'API endpoint not found (404).';
  }
  if (status >= 500) {
    return `Server error (${status}).`;
  }
  return fallbackMessage;
}

export async function parseApiResult<T extends { error?: string }>(
  resp: Response,
  fallbackMessage: string
): Promise<{ data: T | null; errorMessage: string }> {
  const data = await parseJsonResponse<T>(resp);
  const errorMessage =
    data && typeof data.error === 'string' && data.error.trim().length > 0
      ? data.error
      : formatStatusFallback(resp.status, fallbackMessage);
  return { data, errorMessage };
}

export async function readApiErrorMessage(
  resp: Response,
  fallbackMessage: string
): Promise<string> {
  const { errorMessage } = await parseApiResult<{ error?: string }>(resp, fallbackMessage);
  return errorMessage;
}
