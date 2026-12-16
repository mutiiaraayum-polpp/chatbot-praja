import { KbDashboardClient } from "@/components/KbDashboardClient";
import { Navbar } from "@/components/Navbar";
import { filterDocumentsForRole } from "@/lib/auth/rbac";
import { getCurrentUser } from "@/lib/auth/session";
import { getKnowledgeIndex } from "@/lib/knowledge/loader";
import type { PublicDocumentDTO } from "@/types/chat";

export const dynamic = "force-dynamic";

export default async function KnowledgeBasePage() {
  const user = await getCurrentUser();
  const index = getKnowledgeIndex();
  const visible = filterDocumentsForRole(index.documents, user);

  const documents: PublicDocumentDTO[] = visible.map((doc) => ({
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

  return (
    <div className="min-h-screen">
      <Navbar user={user} />
      <main>
        <KbDashboardClient
          role={user.role}
          generatedAt={index.generatedAt}
          documents={documents}
        />
      </main>
    </div>
  );
}
