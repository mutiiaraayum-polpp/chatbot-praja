import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Lock,
  SkipForward,
  XCircle,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { canViewProcessingDiagnostics, filterDocumentsForRole } from "@/lib/auth/rbac";
import { getCurrentUser } from "@/lib/auth/session";
import { getKnowledgeIndex } from "@/lib/knowledge/loader";

export const dynamic = "force-dynamic";

export default async function ProcessingStatusPage() {
  const user = await getCurrentUser();
  const index = getKnowledgeIndex();
  const isAdmin = canViewProcessingDiagnostics(user.role);
  const visibleDocs = filterDocumentsForRole(index.documents, user);

  return (
    <div className="min-h-screen">
      <Navbar user={user} />
      <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-praja-900">
              Status Pemrosesan Knowledge Base
            </h1>
            <p className="mt-1 text-sm text-praja-700">
              Informasi pipeline ekstraksi, chunking, embedding Gemini, dan validasi indeks lokal.
            </p>
          </div>
          <Link
            href="/kb"
            className="rounded-xl border border-praja-300 bg-praja-200/80 px-4 py-2 text-xs font-semibold text-praja-900 hover:bg-praja-300"
          >
            Kembali ke Inventaris
          </Link>
        </div>

        {/* Konfigurasi Pipeline */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-praja-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs text-praja-700">
              <span>Model Embedding</span>
              <Cpu className="h-4 w-4 text-praja-600" />
            </div>
            <p className="mt-2 font-mono text-sm font-bold text-praja-900">
              {index.embeddingModel}
            </p>
            <p className="mt-1 text-xs text-praja-600">
              Dimensi vektor: {index.embeddingDimensions}
            </p>
          </div>

          <div className="rounded-2xl border border-praja-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs text-praja-700">
              <span>Konfigurasi Chunk</span>
              <Activity className="h-4 w-4 text-praja-600" />
            </div>
            <p className="mt-2 text-sm font-bold text-praja-900">
              ~{index.chunkConfig.targetTokens} token
            </p>
            <p className="mt-1 text-xs text-praja-600">
              Overlap: ~{index.chunkConfig.overlapTokens} token
            </p>
          </div>

          <div className="rounded-2xl border border-praja-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs text-praja-700">
              <span>Dokumen Terindeks</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-700" />
            </div>
            <p className="mt-2 text-2xl font-bold text-praja-900">
              {isAdmin
                ? index.stats.indexedDocuments
                : visibleDocs.filter((d) => d.processingState === "Indexed").length}
            </p>
            <p className="mt-1 text-xs text-praja-600">
              Total chunks:{" "}
              {isAdmin
                ? index.stats.totalChunks
                : visibleDocs.reduce((s, d) => s + d.chunkCount, 0)}
            </p>
          </div>

          <div className="rounded-2xl border border-praja-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs text-praja-700">
              <span>Dilewati / Gagal</span>
              <AlertTriangle className="h-4 w-4 text-amber-700" />
            </div>
            <p className="mt-2 text-2xl font-bold text-praja-900">
              {isAdmin
                ? `${index.stats.skippedDocuments} / ${index.stats.failedDocuments}`
                : "Khusus Admin"}
            </p>
            <p className="mt-1 text-xs text-praja-600">
              Waktu build:{" "}
              {new Date(index.generatedAt).toLocaleString("id-ID", {
                dateStyle: "short",
                timeStyle: "short",
              })}
            </p>
          </div>
        </section>

        {!isAdmin && (
          <div className="flex items-center justify-between gap-4 rounded-2xl border border-praja-300 bg-praja-100 p-4 text-sm text-praja-900">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-praja-700" />
              <span>
                Diagnostik detail dokumen Draft/Archived, laporan gagal, dan dokumen Internal hanya ditampilkan untuk role ADMIN.
              </span>
            </div>
            <Link
              href="/login"
              className="shrink-0 rounded-xl bg-praja-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-praja-700"
            >
              Masuk Admin
            </Link>
          </div>
        )}

        {/* Log Pemrosesan per Dokumen */}
        <section className="rounded-2xl border border-praja-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-praja-900">
            Hasil Pemrosesan Dokumen ({visibleDocs.length})
          </h2>
          <div className="mt-4 space-y-2.5">
            {visibleDocs.map((doc) => (
              <div
                key={doc.documentId}
                className="flex flex-col justify-between gap-2 rounded-xl border border-praja-100 bg-praja-50/60 p-3 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-praja-800">
                      {doc.documentId}
                    </span>
                    <Link
                      href={`/kb/${doc.documentId}`}
                      className="text-sm font-semibold text-praja-900 hover:underline"
                    >
                      {doc.title}
                    </Link>
                    <span className="rounded bg-praja-200 px-1.5 py-0.5 text-[10px] font-semibold text-praja-900">
                      {doc.accessMode}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-praja-700">{doc.processingNote}</p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {doc.processingState === "Indexed" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Indexed
                    </span>
                  ) : doc.processingState === "Skipped" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
                      <SkipForward className="h-3.5 w-3.5" />
                      Skipped
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-800">
                      <XCircle className="h-3.5 w-3.5" />
                      Failed
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {isAdmin && index.failed.length > 0 && (
          <section className="rounded-2xl border border-red-200 bg-red-50 p-5">
            <h2 className="text-base font-bold text-red-900">
              Laporan Dokumen Gagal ({index.failed.length})
            </h2>
            <ul className="mt-3 space-y-2 text-xs text-red-800">
              {index.failed.map((item) => (
                <li key={item.documentId}>
                  <span className="font-mono font-bold">{item.documentId}</span> ({item.title}):{" "}
                  {item.reason}
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
