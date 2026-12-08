import { createMiddleware, createStart } from "@tanstack/react-start";

const safeRequests = createMiddleware({ type: "request" }).server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (isClientAbort(error)) return new Response(null, { status: 204 });
    console.error("[ekonomka] request failed", error);
    throw error;
  }
});

function isClientAbort(error: unknown): boolean {
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (current && typeof current === "object" && !seen.has(current)) {
    seen.add(current);
    const err = current as { name?: string; code?: string; message?: string; cause?: unknown };
    if (err.name === "AbortError" || err.code === "ECONNRESET" || err.code === "EPIPE" || err.code === "UND_ERR_ABORTED") return true;
    if (typeof err.message === "string" && /aborted|econnreset|socket hang up/i.test(err.message)) return true;
    current = err.cause;
  }
  return false;
}

export const startInstance = createStart(() => ({
  requestMiddleware: [safeRequests],
}));
