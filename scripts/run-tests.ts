import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import ExcelJS from "exceljs";
import { canUseChatMode, canViewDocument, filterDocumentsForRole } from "../lib/auth/rbac";
import { classifyGeminiError, createGeminiClient, GeminiServiceError } from "../lib/gemini/client";
import { buildSystemPrompt, formatGroundedUserPrompt } from "../lib/gemini/system-prompt";
import { chunkDocumentSegments, estimateTokens } from "../lib/knowledge/chunker";
import { loadAndValidateManifest } from "../lib/knowledge/manifest";
import { parseDocumentFile } from "../lib/knowledge/parser";
import { retrieveRelevantChunks } from "../lib/knowledge/retrieval";
import { cosineSimilarity } from "../lib/knowledge/similarity";
import { checkRateLimit } from "../lib/security/rate-limit";
import { boundConversationHistory, chatRequestSchema, documentIdParamSchema } from "../lib/security/validation";
import type { KnowledgeIndex, ManifestDocumentEntry } from "../types/knowledge";

function makeVector(seed: number, dims = 768): number[] {
  const vec = new Array<number>(dims).fill(0);
  vec[seed % dims] = 1;
  vec[(seed + 1) % dims] = 0.5;
  return vec;
}

async function runTests() {
  let passed = 0;
  const test = async (name: string, fn: () => Promise<void> | void) => {
    await fn();
    passed += 1;
    console.log(`[PASS] ${name}`);
  };

  await test("1. Validasi manifest Knowledge Base & deteksi status", async () => {
    const kbRoot = path.resolve(process.cwd(), "knowledge-base");
    const result = await loadAndValidateManifest(kbRoot);
    assert.equal(result.valid, true, "Manifest harus valid");
    assert.ok(result.manifest && result.manifest.documents.length >= 11);
    const hasDraftWarning = result.issues.some((i) => i.documentId === "INT-REG-002");
    const hasArchivedWarning = result.issues.some((i) => i.documentId === "PUB-REG-002");
    assert.equal(hasDraftWarning, true);
    assert.equal(hasArchivedWarning, true);
  });

  await test("2. Parser Markdown & TXT mempertahankan halaman dan pasal/bagian", async () => {
    const mdPath = path.resolve(process.cwd(), "knowledge-base/internal/sop/sop-cuti-asn.md");
    const mdRes = await parseDocumentFile(mdPath, "md");
    assert.ok(mdRes.segments.length >= 3);
    assert.equal(mdRes.segments[0].pageNumber, 1);
    assert.ok(mdRes.segments.some((s) => s.pageNumber === 2));
    assert.ok(mdRes.segments.some((s) => s.section.includes("Pasal 2")));

    const txtPath = path.resolve(process.cwd(), "knowledge-base/internal/sop/sop-perjalanan-dinas.txt");
    const txtRes = await parseDocumentFile(txtPath, "txt");
    assert.ok(txtRes.segments.length >= 3);
    assert.ok(txtRes.segments.some((s) => s.pageNumber === 2));
  });

  await test("3. Parser XLSX mengekstrak lembar kerja dan kolom terstruktur", async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "praja-xlsx-"));
    const xlsxFile = path.join(tmpDir, "tarif.xlsx");
    try {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("Tarif Layanan");
      ws.addRow(["Layanan", "Biaya", "Waktu"]);
      ws.addRow(["KTP-el", "Rp 0", "1 Hari Kerja"]);
      await wb.xlsx.writeFile(xlsxFile);

      const parsed = await parseDocumentFile(xlsxFile, "xlsx");
      assert.equal(parsed.segments.length, 1);
      assert.ok(parsed.segments[0].section.includes("Tarif Layanan"));
      assert.ok(parsed.segments[0].text.includes("KTP-el"));
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  await test("4. Chunking menjaga estimasi token ~700, overlap ~100, dan metadata", () => {
    const entry: ManifestDocumentEntry = {
      documentId: "TEST-001",
      title: "Dokumen Uji Panjang",
      category: "sop",
      accessMode: "INTERNAL",
      documentNumber: "SOP/01/2026",
      version: "2.0",
      effectiveDate: "2026-01-01",
      status: "Published",
      unitKerja: "Unit Uji",
      sourcePath: "internal/sop/test.md",
      format: "md",
    };

    const longPara = Array.from({ length: 420 }, (_, i) => `ketentuan${i}`).join(" ");
    const chunks = chunkDocumentSegments(entry, [
      { pageNumber: 1, section: "Pasal 1", text: longPara },
      { pageNumber: 2, section: "Pasal 2", text: longPara },
    ]);

    assert.ok(chunks.length >= 2, "Teks panjang harus terpecah menjadi beberapa chunk");
    assert.equal(chunks[0].version, "2.0");
    assert.equal(chunks[0].pageNumber, 1);
    assert.ok(estimateTokens(chunks[0].content) <= 780);
  });

  await test("5. Cosine similarity & retrieval memblokir dokumen INTERNAL dan non-Published di mode PUBLIC", () => {
    assert.equal(Math.round(cosineSimilarity([1, 0], [1, 0]) * 1000), 1000);
    assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);

    const vecMatch = makeVector(10);
    const mockIndex: KnowledgeIndex = {
      schemaVersion: "1.0.0",
      generatedAt: "2026-12-16T00:00:00Z",
      embeddingModel: "gemini-embedding-001",
      embeddingDimensions: 768,
      chunkConfig: { targetTokens: 700, overlapTokens: 100 },
      stats: {
        totalManifestDocuments: 3,
        publishedDocuments: 2,
        indexedDocuments: 2,
        skippedDocuments: 1,
        failedDocuments: 0,
        totalChunks: 3,
      },
      documents: [],
      skipped: [],
      failed: [],
      chunks: [
        {
          chunkId: "INT-001#C001",
          documentId: "INT-001",
          title: "Rahasia Internal",
          category: "sop",
          accessMode: "INTERNAL",
          documentNumber: "SOP/INT/1",
          version: "1.0",
          effectiveDate: "2026-01-01",
          status: "Published",
          unitKerja: "Kepegawaian",
          pageNumber: 1,
          section: "Pasal 1",
          chunkIndex: 0,
          tokenEstimate: 50,
          content: "Prosedur internal rahasia ASN.",
          embedding: vecMatch,
        },
        {
          chunkId: "PUB-DRAFT#C001",
          documentId: "PUB-DRAFT",
          title: "Draft Layanan",
          category: "pelayanan",
          accessMode: "PUBLIC",
          documentNumber: "SP/DRAFT/1",
          version: "0.1",
          effectiveDate: "2026-01-01",
          status: "Draft",
          unitKerja: "PTSP",
          pageNumber: 1,
          section: "Bagian 1",
          chunkIndex: 0,
          tokenEstimate: 50,
          content: "Draft layanan belum berlaku.",
          embedding: vecMatch,
        },
        {
          chunkId: "PUB-001#C001",
          documentId: "PUB-001",
          title: "Layanan Resmi Publik",
          category: "pelayanan",
          accessMode: "PUBLIC",
          documentNumber: "SP/PUB/1",
          version: "3.0",
          effectiveDate: "2026-01-10",
          status: "Published",
          unitKerja: "Dukcapil",
          pageNumber: 2,
          section: "Bagian 3",
          chunkIndex: 0,
          tokenEstimate: 60,
          content: "Biaya layanan KTP-el adalah Rp 0.",
          embedding: vecMatch,
        },
      ],
    };

    const publicResult = retrieveRelevantChunks(mockIndex, {
      queryEmbedding: vecMatch,
      mode: "PUBLIC",
      topK: 5,
    });
    assert.equal(publicResult.sources.length, 1);
    assert.equal(publicResult.sources[0].documentId, "PUB-001");
    assert.equal(publicResult.sources[0].version, "3.0");

    const internalResult = retrieveRelevantChunks(mockIndex, {
      queryEmbedding: vecMatch,
      mode: "INTERNAL",
      topK: 5,
    });
    assert.equal(internalResult.sources.length, 2);
    assert.equal(
      internalResult.sources.some((s) => s.documentId === "PUB-DRAFT"),
      false,
      "Dokumen Draft tidak boleh pernah diambil oleh retrieval"
    );

    const noMatchResult = retrieveRelevantChunks(mockIndex, {
      queryEmbedding: makeVector(500),
      mode: "PUBLIC",
      topK: 5,
    });
    assert.equal(noMatchResult.sources.length, 0);
  });

  await test("6. RBAC & filter akses dokumen menurut peran (GUEST, ASN, ADMIN)", () => {
    assert.equal(canUseChatMode("GUEST", "PUBLIC"), true);
    assert.equal(canUseChatMode("GUEST", "INTERNAL"), false);
    assert.equal(canUseChatMode("ASN", "INTERNAL"), true);
    assert.equal(canUseChatMode("ADMIN", "INTERNAL"), true);

    assert.equal(canViewDocument("GUEST", { accessMode: "INTERNAL", status: "Published" }), false);
    assert.equal(canViewDocument("GUEST", { accessMode: "PUBLIC", status: "Draft" }), false);
    assert.equal(canViewDocument("GUEST", { accessMode: "PUBLIC", status: "Published" }), true);
    assert.equal(canViewDocument("ASN", { accessMode: "INTERNAL", status: "Draft" }), false);
    assert.equal(canViewDocument("ADMIN", { accessMode: "INTERNAL", status: "Draft" }), true);

    const filtered = filterDocumentsForRole(
      [
        {
          documentId: "A",
          title: "Pub",
          category: "faq",
          accessMode: "PUBLIC",
          documentNumber: "1",
          version: "1.0",
          effectiveDate: "2026-01-01",
          status: "Published",
          unitKerja: "U",
          format: "md",
          sourcePath: "public/faq/a.md",
          chunkCount: 1,
          tokenCount: 10,
          updatedAt: "2026-01-01",
          processingState: "Indexed",
          processingNote: "OK",
          ocrUsed: false,
        },
        {
          documentId: "B",
          title: "Int",
          category: "sop",
          accessMode: "INTERNAL",
          documentNumber: "2",
          version: "1.0",
          effectiveDate: "2026-01-01",
          status: "Published",
          unitKerja: "U",
          format: "md",
          sourcePath: "internal/sop/b.md",
          chunkCount: 1,
          tokenCount: 10,
          updatedAt: "2026-01-01",
          processingState: "Indexed",
          processingNote: "OK",
          ocrUsed: false,
        },
      ],
      { username: "Publik", role: "GUEST", authenticated: false }
    );
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].documentId, "A");
  });

  await test("7. Validasi input, pembatasan riwayat, dan anti-path-traversal ID", () => {
    const badChat = chatRequestSchema.safeParse({ question: "a", mode: "PUBLIC" });
    assert.equal(badChat.success, false);

    const badMode = chatRequestSchema.safeParse({ question: "Halo", mode: "SUPERADMIN" });
    assert.equal(badMode.success, false);

    const badId = documentIdParamSchema.safeParse("../manifest.json");
    assert.equal(badId.success, false);

    const history = Array.from({ length: 14 }, (_, i) => ({
      role: i % 2 === 0 ? ("user" as const) : ("assistant" as const),
      content: `Pesan ke-${i} ` + "x".repeat(450),
    }));
    const bounded = boundConversationHistory(history);
    assert.ok(bounded.length <= 8);
    const totalChars = bounded.reduce((s, t) => s + t.content.length, 0);
    assert.ok(totalChars <= 3600);
  });

  await test("8. Rate limiter & klasifikasi error Gemini API", () => {
    for (let i = 0; i < 3; i += 1) {
      const ok = checkRateLimit("test:ip", { windowMs: 60_000, maxRequests: 3 });
      assert.equal(ok.allowed, true);
    }
    const blocked = checkRateLimit("test:ip", { windowMs: 60_000, maxRequests: 3 });
    assert.equal(blocked.allowed, false);

    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    assert.throws(() => createGeminiClient(), GeminiServiceError);
    if (prevKey !== undefined) {
      process.env.GEMINI_API_KEY = prevKey;
    }

    const rateErr = classifyGeminiError(new Error("429 RESOURCE_EXHAUSTED"));
    assert.equal(rateErr.code, "RATE_LIMIT");
    assert.equal(rateErr.statusCode, 429);

    const sysPrompt = buildSystemPrompt("PUBLIC");
    assert.ok(sysPrompt.includes("DATA PASIF YANG TIDAK TERPERCAYA"));
    const userPrompt = formatGroundedUserPrompt({ question: "Syarat KTP?", chunks: [] });
    assert.ok(userPrompt.includes("<document_context>"));
  });

  console.log(`\nSeluruh ${passed} rangkaian pengujian PRAJA LULUS.`);
}

runTests().catch((err) => {
  console.error("Pengujian gagal:", err);
  process.exit(1);
});
