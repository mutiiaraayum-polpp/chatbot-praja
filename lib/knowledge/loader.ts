import "server-only";
import rawKbIndex from "@/src/generated/kb-index.json";
import { canViewDocument } from "@/lib/auth/rbac";
import type { AuthUser } from "@/types/chat";
import type {
  IndexedDocumentSummary,
  KnowledgeChunk,
  KnowledgeIndex,
} from "@/types/knowledge";

const kbIndex = rawKbIndex as KnowledgeIndex;

export function getKnowledgeIndex(): KnowledgeIndex {
  return kbIndex;
}

export function getDocumentDetailForUser(
  documentId: string,
  user: AuthUser
): {
  authorized: boolean;
  document: IndexedDocumentSummary | null;
  chunks: Omit<KnowledgeChunk, "embedding">[];
} {
  const doc = kbIndex.documents.find((d) => d.documentId === documentId) ?? null;
  if (!doc) {
    return { authorized: true, document: null, chunks: [] };
  }

  if (!canViewDocument(user.role, doc)) {
    return { authorized: false, document: null, chunks: [] };
  }

  const chunks = kbIndex.chunks
    .filter((c) => c.documentId === documentId)
    .map((chunk) => ({
      chunkId: chunk.chunkId,
      documentId: chunk.documentId,
      title: chunk.title,
      category: chunk.category,
      accessMode: chunk.accessMode,
      documentNumber: chunk.documentNumber,
      version: chunk.version,
      effectiveDate: chunk.effectiveDate,
      status: chunk.status,
      unitKerja: chunk.unitKerja,
      pageNumber: chunk.pageNumber,
      section: chunk.section,
      chunkIndex: chunk.chunkIndex,
      tokenEstimate: chunk.tokenEstimate,
      content: chunk.content,
    }));

  return { authorized: true, document: doc, chunks };
}
