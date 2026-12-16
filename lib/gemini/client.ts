import { GoogleGenAI } from "@google/genai";

export class GeminiServiceError extends Error {
  public readonly statusCode: number;
  public readonly code: "MISSING_API_KEY" | "RATE_LIMIT" | "UPSTREAM_ERROR" | "INVALID_RESPONSE";

  constructor(
    message: string,
    code: "MISSING_API_KEY" | "RATE_LIMIT" | "UPSTREAM_ERROR" | "INVALID_RESPONSE",
    statusCode = 502
  ) {
    super(message);
    this.name = "GeminiServiceError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    throw new GeminiServiceError(
      "Layanan AI belum dikonfigurasi. Variabel GEMINI_API_KEY tidak tersedia di server.",
      "MISSING_API_KEY",
      503
    );
  }
  return new GoogleGenAI({ apiKey });
}

export function classifyGeminiError(err: unknown): GeminiServiceError {
  if (err instanceof GeminiServiceError) {
    return err;
  }

  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  if (lower.includes("429") || lower.includes("quota") || lower.includes("resource_exhausted")) {
    return new GeminiServiceError(
      "Layanan Gemini sedang mencapai batas kuota sementara. Silakan coba beberapa saat lagi.",
      "RATE_LIMIT",
      429
    );
  }

  if (lower.includes("api_key") || lower.includes("api key") || lower.includes("401") || lower.includes("403")) {
    return new GeminiServiceError(
      "Autentikasi ke layanan Gemini gagal. Periksa konfigurasi GEMINI_API_KEY pada server.",
      "MISSING_API_KEY",
      503
    );
  }

  return new GeminiServiceError(
    "Terjadi gangguan saat berkomunikasi dengan layanan Gemini. Silakan coba kembali.",
    "UPSTREAM_ERROR",
    502
  );
}
