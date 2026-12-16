import "server-only";
import crypto from "crypto";
import { cookies } from "next/headers";
import type { AuthUser, UserRole } from "@/types/chat";

export const SESSION_COOKIE_NAME = "praja_session";
const SESSION_TTL_SECONDS = 60 * 60 * 8; // 8 hours

interface SessionPayload {
  username: string;
  role: Exclude<UserRole, "GUEST">;
  exp: number;
}

function getAuthSecret(): string | null {
  const secret = process.env.AUTH_SECRET?.trim();
  if (secret && secret.length >= 16) {
    return secret;
  }
  if (process.env.NODE_ENV !== "production") {
    // Ephemeral fallback ONLY in local development when AUTH_SECRET is omitted.
    return "praja-dev-ephemeral-secret-change-in-prod";
  }
  return null;
}

function signPayload(encodedPayload: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(encodedPayload).digest("base64url");
}

function timingSafeEqualString(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, "utf8");
  const bBuf = Buffer.from(b, "utf8");
  if (aBuf.length !== bBuf.length) {
    // Compare against dummy buffer to keep constant-time characteristics
    crypto.timingSafeEqual(aBuf, Buffer.alloc(aBuf.length));
    return false;
  }
  return crypto.timingSafeEqual(aBuf, bBuf);
}

export function verifyCredentials(
  username: string,
  password: string
): { valid: boolean; role?: Exclude<UserRole, "GUEST">; username?: string; configError?: string } {
  const adminUser = process.env.ADMIN_USERNAME?.trim();
  const adminPass = process.env.ADMIN_PASSWORD;
  const asnUser = process.env.ASN_USERNAME?.trim();
  const asnPass = process.env.ASN_PASSWORD;

  if (!adminUser && !asnUser) {
    return {
      valid: false,
      configError: "Kredensial autentikasi belum dikonfigurasi pada environment server.",
    };
  }

  if (adminUser && adminPass && timingSafeEqualString(username, adminUser) && timingSafeEqualString(password, adminPass)) {
    return { valid: true, role: "ADMIN", username: adminUser };
  }

  if (asnUser && asnPass && timingSafeEqualString(username, asnUser) && timingSafeEqualString(password, asnPass)) {
    return { valid: true, role: "ASN", username: asnUser };
  }

  return { valid: false };
}

export function createSessionToken(username: string, role: Exclude<UserRole, "GUEST">): string | null {
  const secret = getAuthSecret();
  if (!secret) return null;

  const payload: SessionPayload = {
    username,
    role,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signPayload(encoded, secret);
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined): AuthUser {
  if (!token) {
    return { username: "Publik", role: "GUEST", authenticated: false };
  }
  const secret = getAuthSecret();
  if (!secret) {
    return { username: "Publik", role: "GUEST", authenticated: false };
  }

  const parts = token.split(".");
  if (parts.length !== 2) {
    return { username: "Publik", role: "GUEST", authenticated: false };
  }
  const [encoded, signature] = parts;
  if (!encoded || !signature) {
    return { username: "Publik", role: "GUEST", authenticated: false };
  }

  const expectedSig = signPayload(encoded, secret);
  if (!timingSafeEqualString(signature, expectedSig)) {
    return { username: "Publik", role: "GUEST", authenticated: false };
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionPayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return { username: "Publik", role: "GUEST", authenticated: false };
    }
    if (parsed.role !== "ADMIN" && parsed.role !== "ASN") {
      return { username: "Publik", role: "GUEST", authenticated: false };
    }
    return {
      username: parsed.username,
      role: parsed.role,
      authenticated: true,
    };
  } catch {
    return { username: "Publik", role: "GUEST", authenticated: false };
  }
}

export async function getCurrentUser(): Promise<AuthUser> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}
