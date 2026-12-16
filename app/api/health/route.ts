import { NextResponse } from "next/server";
import { GEMINI_EMBEDDING_DIMENSIONS, GEMINI_EMBEDDING_MODEL } from "@/lib/gemini/config";
import { getKnowledgeIndex } from "@/lib/knowledge/loader";

export const runtime = "nodejs";

export async function GET() {
  const index = getKnowledgeIndex();
  const hasEmbeddings = index.chunks.some((c) => c.embedding.length === GEMINI_EMBEDDING_DIMENSIONS);

  return NextResponse.json({
    status: "ok",
    app: "PRAJA",
    indexGeneratedAt: index.generatedAt,
    embeddingModel: index.embeddingModel || GEMINI_EMBEDDING_MODEL,
    embeddingDimensions: index.embeddingDimensions || GEMINI_EMBEDDING_DIMENSIONS,
    hasEmbeddings,
    publishedDocuments: index.stats.publishedDocuments,
    totalChunks: index.stats.totalChunks,
  });
}
