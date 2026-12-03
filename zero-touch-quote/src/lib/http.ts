import { NextResponse } from "next/server";

/**
 * The intake endpoint is called from arbitrary tradesperson websites, so it
 * allows any origin. No cookies/credentials are involved, which keeps `*` safe.
 */
export const PUBLIC_CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
  Vary: "Origin",
} as const;

export function corsJson(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: PUBLIC_CORS_HEADERS });
}

export function corsPreflight(): NextResponse {
  return new NextResponse(null, { status: 204, headers: PUBLIC_CORS_HEADERS });
}

/** Reads a JSON body with a hard size cap to protect the function. */
export async function readJsonBody(
  request: Request,
  maxBytes = 16 * 1024,
): Promise<{ ok: true; data: unknown } | { ok: false; status: number; error: string }> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > maxBytes) return { ok: false, status: 413, error: "Request body too large" };

  const text = await request.text();
  if (text.length > maxBytes) return { ok: false, status: 413, error: "Request body too large" };

  try {
    return { ok: true, data: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, status: 400, error: "Body must be valid JSON" };
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return typeof error === "string" ? error : JSON.stringify(error);
}
