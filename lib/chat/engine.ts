import "server-only";
import { canUseChatMode } from "@/lib/auth/rbac";
import { classifyGeminiError, createGeminiClient, GeminiServiceError } from "@/lib/gemini/client";
import { getGeminiChatModel } from "@/lib/gemini/config";
import { generateQueryEmbedding } from "@/lib/gemini/embedding";
import { buildSystemPrompt, formatGroundedUserPrompt } from "@/lib/gemini/system-prompt";
import { getKnowledgeIndex } from "@/lib/knowledge/loader";
import { retrieveRelevantChunks } from "@/lib/knowledge/retrieval";
import { safeLogger } from "@/lib/security/logger";
import { boundConversationHistory, stripControlChars } from "@/lib/security/validation";
import type { AuthUser, ChatHistoryTurn, ChatResponseBody } from "@/types/chat";
import type { AccessMode, DocumentCategory } from "@/types/knowledge";

export class ChatAccessError extends Error {
  public readonly statusCode: number;
  constructor(message: string, statusCode = 403) {
    super(message);
    this.name = "ChatAccessError";
    this.statusCode = statusCode;
  }
}

export async function runPrajaChat(params: {
  user: AuthUser;
  question: string;
  mode: AccessMode;
  category?: DocumentCategory | "all";
  history?: ChatHistoryTurn[];
}): Promise<ChatResponseBody> {
  if (!canUseChatMode(params.user.role, params.mode)) {
    throw new ChatAccessError(
      "Akses ditolak. Mode INTERNAL hanya dapat digunakan oleh ASN atau Admin yang telah masuk.",
      params.user.authenticated ? 403 : 401
    );
  }

  const cleanQuestion = stripControlChars(params.question);
  const boundedHistory = boundConversationHistory(params.history ?? []);
  const kbIndex = getKnowledgeIndex();
  const modelName = getGeminiChatModel();

  // Pastikan indeks memiliki chunk ber-embedding untuk mode yang diminta
  const eligibleEmbeddedChunks = kbIndex.chunks.filter(
    (c) =>
      c.status === "Published" &&
      c.embedding.length > 0 &&
      (params.mode === "INTERNAL" ? true : c.accessMode === "PUBLIC")
  );

  if (eligibleEmbeddedChunks.length === 0) {
    return {
      answer: `Informasi belum dapat ditelusuri karena indeks embedding basis pengetahuan untuk mode ${params.mode} belum tersedia. Administrator perlu menjalankan \`npm run kb:build\` dengan GEMINI_API_KEY yang valid terlebih dahulu.`,
      mode: params.mode,
      found: false,
      sources: [],
      indexGeneratedAt: kbIndex.generatedAt,
      model: modelName,
    };
  }

  // 1. Buat embedding pertanyaan
  const queryEmbedding = await generateQueryEmbedding(cleanQuestion);

  // 2. Retrieval dengan filter akses server-side & batas maksimal 5 chunk
  const { sources, matchedChunks } = retrieveRelevantChunks(kbIndex, {
    queryEmbedding,
    mode: params.mode,
    category: params.category,
    topK: 5,
  });

  // 3. Jika tidak ada chunk relevan, kembalikan respons aman tanpa mengarang
  if (matchedChunks.length === 0) {
    safeLogger.info("chat.no_match", { mode: params.mode, role: params.user.role });
    return {
      answer: `Informasi yang Anda tanyakan belum ditemukan dalam basis pengetahuan resmi PRAJA untuk mode ${params.mode}.\n\nSaran: coba gunakan kata kunci yang lebih spesifik sesuai nama layanan, prosedur, atau nomor regulasi terkait.`,
      mode: params.mode,
      found: false,
      sources: [],
      indexGeneratedAt: kbIndex.generatedAt,
      model: modelName,
    };
  }

  // 4. Kirim konteks terverifikasi ke Gemini
  const ai = createGeminiClient();
  const systemInstruction = buildSystemPrompt(params.mode);
  const groundedPrompt = formatGroundedUserPrompt({
    question: cleanQuestion,
    chunks: matchedChunks,
  });

  const contents = [
    ...boundedHistory.map((turn) => ({
      role: turn.role === "assistant" ? ("model" as const) : ("user" as const),
      parts: [{ text: turn.content }],
    })),
    {
      role: "user" as const,
      parts: [{ text: groundedPrompt }],
    },
  ];

  try {
    const response = await ai.models.generateContent({
      model: modelName,
      contents,
      config: {
        systemInstruction,
        temperature: 0.15,
        topP: 0.9,
      },
    });

    const answerText = response.text?.trim();
    if (!answerText) {
      throw new GeminiServiceError(
        "Gemini mengembalikan respons kosong.",
        "INVALID_RESPONSE",
        502
      );
    }

    safeLogger.info("chat.success", {
      mode: params.mode,
      role: params.user.role,
      matchedChunks: matchedChunks.length,
    });

    return {
      answer: answerText,
      mode: params.mode,
      found: true,
      sources,
      indexGeneratedAt: kbIndex.generatedAt,
      model: modelName,
    };
  } catch (err) {
    throw classifyGeminiError(err);
  }
}
