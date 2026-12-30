"use client";
export class ApiError extends Error { constructor(message: string, public status: number, public code: string, public fields: Record<string, string> = {}) { super(message); } }
export async function api<T = any>(url: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let r: Response;
  try { r = await fetch(url, { method: init.method ?? (init.body !== undefined ? "POST" : "GET"), headers: init.body !== undefined ? { "content-type": "application/json" } : undefined, body: init.body !== undefined ? JSON.stringify(init.body) : undefined }); }
  catch { throw new ApiError("We could not reach the server. Check your connection and try again.", 0, "offline"); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(data.error ?? "Something went wrong. Please try again.", r.status, data.code ?? "error", data.fields);
  return data as T;
}
