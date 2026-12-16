import { ChatWorkspace } from "@/components/ChatWorkspace";
import { Navbar } from "@/components/Navbar";
import { filterDocumentsForRole } from "@/lib/auth/rbac";
import { getCurrentUser } from "@/lib/auth/session";
import { GEMINI_EMBEDDING_DIMENSIONS } from "@/lib/gemini/config";
import { getKnowledgeIndex } from "@/lib/knowledge/loader";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getCurrentUser();
  const index = getKnowledgeIndex();
  const visiblePublishedCount = filterDocumentsForRole(index.documents, user).filter(
    (d) => d.status === "Published"
  ).length;
  const hasEmbeddings = index.chunks.some(
    (c) => c.embedding.length === GEMINI_EMBEDDING_DIMENSIONS
  );

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar user={user} />
      <main className="flex flex-1 flex-col">
        <ChatWorkspace
          user={user}
          hasEmbeddings={hasEmbeddings}
          publishedCount={visiblePublishedCount}
          indexGeneratedAt={index.generatedAt}
        />
      </main>
    </div>
  );
}
