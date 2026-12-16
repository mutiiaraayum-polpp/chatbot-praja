import Link from "next/link";
import { ArrowLeft, FileText, Lock, ShieldAlert } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { getCurrentUser } from "@/lib/auth/session";
import { getDocumentDetailForUser } from "@/lib/knowledge/loader";

export const dynamic = "force-dynamic";

export default async function DocumentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await getCurrentUser();
  const detail = getDocumentDetailForUser(id, user);

  return (
    <div className="min-h-screen">
      <Navbar user={user} />
      <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        <Link
          href="/kb"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-praja-700 hover:text-praja-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kembali ke Dashboard Knowledge Base</span>
        </Link>

        {!detail.authorized ? (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-6 text-amber-900">
            <div className="flex items-center gap-2 font-bold">
              <Lock className="h-5 w-5" />
              <span>Akses Dokumen Dibatasi</span>
            </div>
            <p className="mt-2 text-sm">
              Dokumen ini bersifat internal atau belum berstatus Published. Silakan masuk sebagai ASN atau Admin untuk melihat detailnya.
            </p>
            <Link
              href="/login"
              className="mt-4 inline-block rounded-xl bg-praja-600 px-4 py-2 text-xs font-semibold text-white hover:bg-praja-700"
            >
              Masuk ASN / Admin
            </Link>
          </div>
        ) : !detail.document ? (
          <div className="rounded-2xl border border-praja-200 bg-white p-6 text-center">
            <ShieldAlert className="mx-auto h-8 w-8 text-praja-600" />
            <h1 className="mt-2 text-lg font-bold text-praja-900">
              Dokumen Tidak Ditemukan
            </h1>
            <p className="mt-1 text-sm text-praja-700">
              Document ID <code className="font-mono">{id}</code> tidak terdaftar pada indeks Knowledge Base.
            </p>
          </div>
        ) : (
          <>
            <section className="rounded-2xl border border-praja-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-praja-200 px-2 py-0.5 font-mono text-xs font-semibold text-praja-900">
                      {detail.document.documentId}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                        detail.document.accessMode === "INTERNAL"
                          ? "bg-amber-100 text-amber-900"
                          : "bg-praja-300/70 text-praja-900"
                      }`}
                    >
                      {detail.document.accessMode}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        detail.document.status === "Published"
                          ? "bg-emerald-100 text-emerald-800"
                          : detail.document.status === "Draft"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {detail.document.status}
                    </span>
                  </div>
                  <h1 className="mt-2 text-2xl font-bold text-praja-900">
                    {detail.document.title}
                  </h1>
                  {detail.document.description && (
                    <p className="mt-1 text-sm text-praja-700">
                      {detail.document.description}
                    </p>
                  )}
                </div>
              </div>

              <dl className="mt-6 grid gap-4 border-t border-praja-100 pt-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <dt className="text-xs text-praja-600">Nomor Dokumen</dt>
                  <dd className="font-semibold text-praja-900">
                    {detail.document.documentNumber}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-praja-600">Versi &amp; Tanggal Berlaku</dt>
                  <dd className="font-semibold text-praja-900">
                    v{detail.document.version} ({detail.document.effectiveDate})
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-praja-600">Unit Kerja</dt>
                  <dd className="font-semibold text-praja-900">
                    {detail.document.unitKerja}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-praja-600">Kategori &amp; Format</dt>
                  <dd className="font-semibold uppercase text-praja-900">
                    {detail.document.category} • {detail.document.format}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-praja-600">Jumlah Chunks</dt>
                  <dd className="font-semibold text-praja-900">
                    {detail.document.chunkCount} chunks (~{detail.document.tokenCount} token)
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-praja-600">Status Pemrosesan</dt>
                  <dd className="font-semibold text-praja-900">
                    {detail.document.processingState}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-praja-600">Catatan Pemrosesan</dt>
                  <dd className="text-xs text-praja-800">
                    {detail.document.processingNote}
                  </dd>
                </div>
              </dl>
            </section>

            <section className="space-y-3">
              <h2 className="text-lg font-bold text-praja-900">
                Daftar Chunk Terindeks ({detail.chunks.length})
              </h2>

              {detail.chunks.length === 0 ? (
                <div className="rounded-2xl border border-praja-200 bg-white p-5 text-sm text-praja-700">
                  Dokumen ini tidak memiliki chunk aktif pada indeks (misalnya berstatus Draft/Archived atau belum di-build dengan <code className="font-mono">npm run kb:build</code>).
                </div>
              ) : (
                <div className="space-y-3">
                  {detail.chunks.map((chunk) => (
                    <article
                      key={chunk.chunkId}
                      className="rounded-2xl border border-praja-200 bg-white p-4 shadow-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-praja-100 pb-2 text-xs">
                        <div className="flex items-center gap-2 font-semibold text-praja-800">
                          <FileText className="h-4 w-4 text-praja-600" />
                          <span className="font-mono">{chunk.chunkId}</span>
                          <span>•</span>
                          <span>{chunk.section}</span>
                        </div>
                        <div className="flex items-center gap-2 text-praja-600">
                          <span>
                            {chunk.pageNumber !== null
                              ? `Halaman ${chunk.pageNumber}`
                              : "Tanpa nomor halaman"}
                          </span>
                          <span>•</span>
                          <span>~{chunk.tokenEstimate} token</span>
                        </div>
                      </div>
                      <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-praja-900">
                        {chunk.content}
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
