import { NextResponse } from "next/server";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  verifyCredentials,
} from "@/lib/auth/session";
import { safeLogger } from "@/lib/security/logger";
import { checkRateLimit, extractClientIdentifier } from "@/lib/security/rate-limit";
import { loginRequestSchema } from "@/lib/security/validation";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const clientId = extractClientIdentifier(request.headers);
  const limit = checkRateLimit(`login:${clientId}`, {
    windowMs: 15 * 60 * 1000,
    maxRequests: 10,
  });

  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan login. Silakan coba lagi nanti." },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = loginRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Input login tidak valid." },
      { status: 400 }
    );
  }

  const result = verifyCredentials(parsed.data.username, parsed.data.password);
  if (result.configError) {
    safeLogger.error("auth.config_missing");
    return NextResponse.json({ error: result.configError }, { status: 503 });
  }

  if (!result.valid || !result.role || !result.username) {
    safeLogger.warn("auth.login_failed", { clientId });
    return NextResponse.json(
      { error: "Username atau password tidak sesuai." },
      { status: 401 }
    );
  }

  const token = createSessionToken(result.username, result.role);
  if (!token) {
    safeLogger.error("auth.secret_missing");
    return NextResponse.json(
      { error: "AUTH_SECRET belum dikonfigurasi pada server." },
      { status: 503 }
    );
  }

  safeLogger.info("auth.login_success", { role: result.role });

  const response = NextResponse.json({
    user: {
      username: result.username,
      role: result.role,
      authenticated: true,
    },
  });

  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 8,
  });

  return response;
}
