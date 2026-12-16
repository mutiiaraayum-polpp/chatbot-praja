import { z } from "zod";
import type { ChatHistoryTurn } from "@/types/chat";

export const MAX_QUESTION_LENGTH = 1500;
export const MAX_HISTORY_TURNS = 8;
export const MAX_HISTORY_TURN_CHARS = 800;
export const MAX_TOTAL_HISTORY_CHARS = 3600;

export const chatRequestSchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, "Pertanyaan minimal 2 karakter.")
    .max(MAX_QUESTION_LENGTH, `Pertanyaan maksimal ${MAX_QUESTION_LENGTH} karakter.`),
  mode: z.enum(["PUBLIC", "INTERNAL"]),
  category: z
    .enum(["all", "sop", "regulasi", "administrasi", "template", "pelayanan", "faq"])
    .optional()
    .default("all"),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(MAX_HISTORY_TURN_CHARS),
      })
    )
    .max(MAX_HISTORY_TURNS * 2)
    .optional()
    .default([]),
});

export const loginRequestSchema = z.object({
  username: z.string().trim().min(2, "Username wajib diisi.").max(64),
  password: z.string().min(4, "Password wajib diisi.").max(128),
});

export const documentIdParamSchema = z
  .string()
  .trim()
  .regex(/^[A-Z0-9_-]{3,40}$/i, "Format Document ID tidak valid.");

export function stripControlChars(input: string): string {
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
}

export function boundConversationHistory(history: ChatHistoryTurn[]): ChatHistoryTurn[] {
  const recent = history.slice(-MAX_HISTORY_TURNS);
  const bounded: ChatHistoryTurn[] = [];
  let totalChars = 0;

  for (let i = recent.length - 1; i >= 0; i -= 1) {
    const cleanedContent = stripControlChars(recent[i].content).slice(0, MAX_HISTORY_TURN_CHARS);
    if (!cleanedContent) continue;
    if (totalChars + cleanedContent.length > MAX_TOTAL_HISTORY_CHARS) {
      break;
    }
    totalChars += cleanedContent.length;
    bounded.unshift({
      role: recent[i].role,
      content: cleanedContent,
    });
  }

  return bounded;
}
