import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { ChatAccessError, runPrajaChat } from "@/lib/chat/engine";
import { GeminiServiceError } from "@/lib/gemini/client";
import { safeLogger } from "@/lib/security/logger";
import { checkRateLimit, extractClientIdentifier } from "@/lib/security/rate-limit";
import { chatRequestSchema } from "@/lib/security/validation";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const clientId = extractClientIdentifier(request.headers);
  const limit = checkRateLimit(`chat:${clientId}`, {
    windowMs: 60 * 1000,
    maxRequests: 20,
  });

  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Batas permintaan tercapai. Silakan tunggu sebentar sebelum bertanya kembali." },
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

  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Permintaan tidak valid." },
      { status: 400 }
    );
  }

  const user = await getCurrentUser();

  try {
    const result = await runPrajaChat({
      user,
      question: parsed.data.question,
      mode: parsed.data.mode,
      category: parsed.data.category,
      history: parsed.data.history,
    });

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof ChatAccessError) {
      safeLogger.warn("chat.access_denied", {
        mode: parsed.data.mode,
        role: user.role,
      });
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }

    if (err instanceof GeminiServiceError) {
      safeLogger.error("chat.gemini_error", { code: err.code });
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }

    safeLogger.error("chat.unexpected_error");
    return NextResponse.json(
      { error: "Terjadi kesalahan internal pada server chat." },
      { status: 500 }
    );
  }
}
