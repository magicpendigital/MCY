// Bounded reader for provider responses (moved unchanged from openRouter.ts in slice S1).
// Bound streamed responses too; never serialize raw provider errors to callers/logs.
export async function readBoundedProviderJson(response: Response, maxBytes: number, timeoutMs = 8000): Promise<unknown> {
  const length = response.headers.get("content-length");
  if (length && (!/^\d+$/.test(length) || Number(length) > maxBytes)) {
    void response.body?.cancel().catch(() => undefined);
    throw new Error("provider_response_too_large");
  }
  if (!response.body) throw new Error("empty_provider_response");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error("provider_response_timeout"));
      void reader.cancel().catch(() => undefined);
    }, timeoutMs);
  });
  try {
    while (true) {
      const { done, value } = await Promise.race([reader.read(), timedOut]);
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw new Error("provider_response_too_large");
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch (error) {
    void reader.cancel().catch(() => undefined);
    throw error;
  } finally {
    clearTimeout(timer);
    reader.releaseLock();
  }
}

/**
 * Read a small error body only to classify it (spend limit, block). Never throws, never returns the text itself to a
 * caller: adapters read one or two known fields and drop the rest.
 */
export async function readProviderErrorBody(response: Response, maxBytes = 16384, timeoutMs = 2000): Promise<unknown> {
  try {
    return await readBoundedProviderJson(response, maxBytes, timeoutMs);
  } catch {
    void response.body?.cancel().catch(() => undefined);
    return null;
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
