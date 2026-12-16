import { filterChunksForAccessMode } from "@/lib/auth/rbac";
import { cosineSimilarity } from "@/lib/knowledge/similarity";
import type { ChatSourceReference } from "@/types/chat";
import type {
  AccessMode,
  DocumentCategory,
  KnowledgeChunk,
  KnowledgeIndex,
} from "@/types/knowledge";

export interface RetrievalParams {
  queryEmbedding: number[];
  mode: AccessMode;
  category?: DocumentCategory | "all";
  topK?: number;
  minSimilarity?: number;
}

export const MAX_TOP_K = 5;
export const DEFAULT_MIN_SIMILARITY = 0.35;

export function retrieveRelevantChunks(
  index: KnowledgeIndex,
  params: RetrievalParams
): { sources: ChatSourceReference[]; matchedChunks: KnowledgeChunk[] } {
  const limit = Math.min(Math.max(params.topK ?? MAX_TOP_K, 1), MAX_TOP_K);
  const minScore = params.minSimilarity ?? DEFAULT_MIN_SIMILARITY;

  // 1. Server-side access control + Published filter
  let eligible = filterChunksForAccessMode(index.chunks, params.mode);

  // 2. Optional category filter
  if (params.category && params.category !== "all") {
    eligible = eligible.filter((chunk) => chunk.category === params.category);
  }

  // 3. Score with cosine similarity
  const scored = eligible
    .filter((chunk) => Array.isArray(chunk.embedding) && chunk.embedding.length > 0)
    .map((chunk) => ({
      chunk,
      score: cosineSimilarity(params.queryEmbedding, chunk.embedding),
    }))
    .filter((item) => item.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  const sources: ChatSourceReference[] = scored.map(({ chunk, score }) => ({
    chunkId: chunk.chunkId,
    documentId: chunk.documentId,
    title: chunk.title,
    documentNumber: chunk.documentNumber,
    version: chunk.version,
    effectiveDate: chunk.effectiveDate,
    accessMode: chunk.accessMode,
    category: chunk.category,
    unitKerja: chunk.unitKerja,
    pageNumber: chunk.pageNumber,
    section: chunk.section,
    similarityScore: Number(score.toFixed(4)),
    excerpt:
      chunk.content.length > 280
        ? `${chunk.content.slice(0, 280).trim()}...`
        : chunk.content,
  }));

  return {
    sources,
    matchedChunks: scored.map((item) => item.chunk),
  };
}
