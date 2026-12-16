"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  BookOpen,
  ExternalLink,
  FileCheck2,
  GitBranch,
  Layers,
  Search,
} from "lucide-react";
import type { PublicDocumentDTO, UserRole } from "@/types/chat";

interface KbDashboardClientProps {
  role: UserRole;
  generatedAt: string;
  documents: PublicDocumentDTO[];
}

export function KbDashboardClient({
  role,
  generatedAt,
  documents,
}: KbDashboardClientProps) {
  const [search, setSearch] = useState("");
  const [accessFilter, setAccessFilter] = useState<"ALL" | "PUBLIC" | "INTERNAL">("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((doc) => {
      if (accessFilter !== "ALL" && doc.accessMode !== accessFilter) return false;
      if (statusFilter !== "ALL" && doc.status !== statusFilter) return false;
      if (categoryFilter !== "ALL" && doc.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.documentId.toLowerCase().includes(q) ||
        doc.documentNumber.toLowerCase().includes(q) ||
        doc.unitKerja.toLowerCase().includes(q)
      );
    });
  }, [documents, search, accessFilter, statusFilter, categoryFilter]);

  const totalChunks = documents.reduce((sum, d) => sum + d.chunkCount, 0);
  const publishedCount = documents.filter((d) => d.status === "Published").length;
  const internalCount = documents.filter((d) => d.accessMode === "INTERNAL").length;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-praja-900">
            Dashboard Knowledge Base
          </h1>
          <p className="mt-1 text-sm text-praja-700">
            Inventaris dokumen resmi yang menjadi sumber jawaban PRAJA (hak akses saat ini:{" "}
            <span className="font-semibold text-praja-900">{role}</span>).
          </p>
        </div>

        <Link
          href="/kb/status"
          className="inline-flex items-center gap-2 rounded-xl border border-praja-300 bg-praja-200/80 px-4 py-2 text-xs font-semibold text-praja-900 transition hover:bg-praja-300"
        >
          <Layers className="h-4 w-4" />
          <span>Lihat Status Pemrosesan</span>
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-praja-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-praja-700">
            <span>Dokumen Terlihat</span>
            <BookOpen className="h-4 w-4 text-praja-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-praja-900">{documents.length}</p>
          <p className="mt-1 text-[11px] text-praja-600">
            {publishedCount} berstatus Published
          </p>
        </div>

        <div className="rounded-2xl border border-praja-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-praja-700">
            <span>Total Chunks Aktif</span>
            <FileCheck2 className="h-4 w-4 text-praja-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-praja-900">{totalChunks}</p>
          <p className="mt-1 text-[11px] text-praja-600">
            Target 700 token / overlap 100
          </p>
        </div>

        <div className="rounded-2xl border border-praja-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-praja-700">
            <span>Dokumen Internal</span>
            <Layers className="h-4 w-4 text-praja-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-praja-900">{internalCount}</p>
          <p className="mt-1 text-[11px] text-praja-600">
            {role === "GUEST"
              ? "Login ASN/Admin untuk akses internal"
              : "Tersedia untuk mode Internal ASN"}
          </p>
        </div>

        <div className="rounded-2xl border border-praja-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-praja-700">
            <span>Pembaruan Terakhir</span>
            <GitBranch className="h-4 w-4 text-praja-600" />
          </div>
          <p className="mt-2 text-sm font-bold text-praja-900">
            {new Date(generatedAt).toLocaleString("id-ID", {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </p>
          <p className="mt-1 text-[11px] text-praja-600">
            Diperbarui via Git &amp; build lokal
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-2xl border border-praja-200 bg-white p-4 shadow-sm">
        <div className="grid gap-3 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-praja-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari ID, judul, nomor dokumen, atau unit kerja..."
              className="w-full rounded-xl border border-praja-300 bg-praja-50 py-2 pl-9 pr-3 text-sm text-praja-900 focus:border-praja-600 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter mode akses"
            value={accessFilter}
            onChange={(e) =>
              setAccessFilter(e.target.value as "ALL" | "PUBLIC" | "INTERNAL")
            }
            className="rounded-xl border border-praja-300 bg-praja-50 px-3 py-2 text-sm text-praja-900 focus:border-praja-600 focus:outline-none"
          >
            <option value="ALL">Semua Mode Akses</option>
            <option value="PUBLIC">PUBLIC</option>
            <option value="INTERNAL">INTERNAL</option>
          </select>

          <div className="flex gap-2">
            <select
              aria-label="Filter kategori"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full rounded-xl border border-praja-300 bg-praja-50 px-3 py-2 text-sm text-praja-900 focus:border-praja-600 focus:outline-none"
            >
              <option value="ALL">Semua Kategori</option>
              <option value="sop">SOP</option>
              <option value="regulasi">Regulasi</option>
              <option value="administrasi">Administrasi</option>
              <option value="template">Template</option>
              <option value="pelayanan">Pelayanan</option>
              <option value="faq">FAQ</option>
            </select>

            {role === "ADMIN" && (
              <select
                aria-label="Filter status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full rounded-xl border border-praja-300 bg-praja-50 px-3 py-2 text-sm text-praja-900 focus:border-praja-600 focus:outline-none"
              >
                <option value="ALL">Semua Status</option>
                <option value="Published">Published</option>
                <option value="Draft">Draft</option>
                <option value="Archived">Archived</option>
              </select>
            )}
          </div>
        </div>
      </div>

      {/* Document Table */}
      <div className="overflow-hidden rounded-2xl border border-praja-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-praja-200 bg-praja-100 text-xs font-semibold uppercase tracking-wider text-praja-800">
                <th className="px-4 py-3">Dokumen</th>
                <th className="px-4 py-3">Kategori &amp; Akses</th>
                <th className="px-4 py-3">Versi &amp; Berlaku</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Chunks</th>
                <th className="px-4 py-3 text-right">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-praja-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-praja-600">
                    Tidak ada dokumen yang sesuai dengan filter.
                  </td>
                </tr>
              ) : (
                filtered.map((doc) => (
                  <tr key={doc.documentId} className="hover:bg-praja-50/70">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-praja-900">{doc.title}</div>
                      <div className="mt-0.5 flex flex-wrap gap-2 text-xs text-praja-700">
                        <span className="font-mono">{doc.documentId}</span>
                        <span>•</span>
                        <span>{doc.documentNumber}</span>
                        <span>•</span>
                        <span>{doc.unitKerja}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <span className="rounded-md bg-praja-100 px-2 py-0.5 text-xs font-medium text-praja-800">
                          {doc.category}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                            doc.accessMode === "INTERNAL"
                              ? "bg-amber-100 text-amber-900"
                              : "bg-praja-300/70 text-praja-900"
                          }`}
                        >
                          {doc.accessMode}
                        </span>
                        <span className="rounded-md border border-praja-200 px-1.5 py-0.5 font-mono text-[11px] uppercase text-praja-700">
                          {doc.format}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-praja-800">
                      <div className="font-semibold">v{doc.version}</div>
                      <div className="text-praja-600">{doc.effectiveDate}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          doc.status === "Published"
                            ? "bg-emerald-100 text-emerald-800"
                            : doc.status === "Draft"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {doc.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-praja-800">
                      <div className="font-semibold">{doc.chunkCount}</div>
                      <div className="text-praja-600">~{doc.tokenCount} tok</div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/kb/${doc.documentId}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-praja-300 bg-praja-100 px-2.5 py-1 text-xs font-semibold text-praja-900 hover:bg-praja-200"
                      >
                        <span>Detail</span>
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Git-based Governance Notice */}
      <div className="rounded-2xl border border-praja-300 bg-praja-100/70 p-4 text-xs leading-relaxed text-praja-800">
        <span className="font-semibold text-praja-900">Pengelolaan Dokumen Berbasis Git:</span>{" "}
        Untuk menjaga kompatibilitas serverless Vercel dan integritas arsip, aplikasi ini tidak menulis file ke penyimpanan runtime. Penambahan atau pembaruan dokumen dilakukan secara lokal pada folder{" "}
        <code className="font-mono">knowledge-base/</code>, diikuti{" "}
        <code className="font-mono">npm run kb:validate</code>,{" "}
        <code className="font-mono">npm run kb:build</code>, commit ke Git, dan deploy ulang ke Vercel.
      </div>
    </div>
  );
}
