import type { AuthUser, UserRole } from "@/types/chat";
import type { AccessMode, IndexedDocumentSummary, KnowledgeChunk } from "@/types/knowledge";

export function canUseChatMode(role: UserRole, mode: AccessMode): boolean {
  if (mode === "PUBLIC") return true;
  return role === "ASN" || role === "ADMIN";
}

export function canViewProcessingDiagnostics(role: UserRole): boolean {
  return role === "ADMIN";
}

export function canViewDocument(role: UserRole, doc: Pick<IndexedDocumentSummary, "accessMode" | "status">): boolean {
  if (role === "ADMIN") {
    return true;
  }
  if (role === "ASN") {
    return doc.status === "Published";
  }
  // GUEST: strictly PUBLIC and Published only
  return doc.accessMode === "PUBLIC" && doc.status === "Published";
}

export function filterDocumentsForRole(
  documents: IndexedDocumentSummary[],
  user: AuthUser
): IndexedDocumentSummary[] {
  return documents.filter((doc) => canViewDocument(user.role, doc));
}

export function filterChunksForAccessMode(
  chunks: KnowledgeChunk[],
  mode: AccessMode
): KnowledgeChunk[] {
  return chunks.filter((chunk) => {
    if (chunk.status !== "Published") return false;
    if (mode === "PUBLIC") {
      return chunk.accessMode === "PUBLIC";
    }
    // INTERNAL mode allows INTERNAL and PUBLIC published references
    return chunk.accessMode === "INTERNAL" || chunk.accessMode === "PUBLIC";
  });
}
