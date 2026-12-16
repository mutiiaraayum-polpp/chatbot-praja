import { NextResponse } from "next/server";
import { canViewProcessingDiagnostics, filterDocumentsForRole } from "@/lib/auth/rbac";
import { getCurrentUser } from "@/lib/auth/session";
import { getKnowledgeIndex } from "@/lib/knowledge/loader";
import type { PublicDocumentDTO } from "@/types/chat";

export const runtime = "nodejs";

export async function GET() {
  const user = await getCurrentUser();
  const index = getKnowledgeIndex();
  const visibleDocs = filterDocumentsForRole(index.documents, user);

  const documents: PublicDocumentDTO[] = visibleDocs.map((doc) => ({
    documentId: doc.documentId,
    title: doc.title,
    category: doc.category,
    accessMode: doc.accessMode,
    documentNumber: doc.documentNumber,
    version: doc.version,
    effectiveDate: doc.effectiveDate,
    status: doc.status,
    unitKerja: doc.unitKerja,
    format: doc.format,
    description: doc.description,
    chunkCount: doc.chunkCount,
    tokenCount: doc.tokenCount,
    updatedAt: doc.updatedAt,
    processingState: doc.processingState,
    processingNote: doc.processingNote,
    ocrUsed: doc.ocrUsed,
  }));

  const isAdmin = canViewProcessingDiagnostics(user.role);

  return NextResponse.json({
    role: user.role,
    generatedAt: index.generatedAt,
    embeddingModel: index.embeddingModel,
    embeddingDimensions: index.embeddingDimensions,
    chunkConfig: index.chunkConfig,
    stats: isAdmin
      ? index.stats
      : {
          totalManifestDocuments: documents.length,
          publishedDocuments: documents.filter((d) => d.status === "Published").length,
          indexedDocuments: documents.filter((d) => d.processingState === "Indexed").length,
          skippedDocuments: 0,
          failedDocuments: 0,
          totalChunks: documents.reduce((sum, d) => sum + d.chunkCount, 0),
        },
    documents,
    skipped: isAdmin ? index.skipped : [],
    failed: isAdmin ? index.failed : [],
  });
}
