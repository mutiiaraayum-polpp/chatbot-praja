import "dotenv/config";
import dotenv from "dotenv";
import fs from "fs/promises";
import path from "path";
import {
  chunkDocumentSegments,
  DEFAULT_OVERLAP_TOKENS,
  DEFAULT_TARGET_CHUNK_TOKENS,
} from "../lib/knowledge/chunker";
import { loadAndValidateManifest, resolveSafeSourcePath } from "../lib/knowledge/manifest";
import { parseDocumentFile } from "../lib/knowledge/parser";
import {
  GEMINI_EMBEDDING_DIMENSIONS,
  GEMINI_EMBEDDING_MODEL,
} from "../lib/gemini/config";
import { generateDocumentEmbedding } from "../lib/gemini/embedding";
import type {
  FailedDocumentReport,
  IndexedDocumentSummary,
  KnowledgeChunk,
  KnowledgeIndex,
  SkippedDocumentReport,
} from "../types/knowledge";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function embedWithRetry(text: string, maxRetries = 3): Promise<number[]> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    try {
      return await generateDocumentEmbedding(text);
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries) {
        const waitMs = attempt * 1200;
        console.warn(`   -> Retry embedding (${attempt}/${maxRetries}) dalam ${waitMs}ms...`);
        await sleep(waitMs);
      }
    }
  }
  throw lastError;
}

async function main() {
  const enableOcr = process.argv.includes("--ocr");
  const kbRoot = path.resolve(process.cwd(), "knowledge-base");
  const outputPath = path.resolve(process.cwd(), "src", "generated", "kb-index.json");

  console.log("=== PRAJA: Knowledge Base Build Pipeline ===");

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    console.error(
      "[ERROR] GEMINI_API_KEY tidak ditemukan atau masih bernilai placeholder."
    );
    console.error(
      "Set GEMINI_API_KEY di .env.local atau environment sebelum menjalankan `npm run kb:build`."
    );
    process.exit(1);
  }

  // 1 & 2. Baca dan validasi manifest
  const validation = await loadAndValidateManifest(kbRoot);
  if (!validation.valid || !validation.manifest) {
    console.error("Validasi manifest gagal:");
    for (const issue of validation.issues) {
      console.error(` - [${issue.severity.toUpperCase()}] ${issue.message}`);
    }
    process.exit(1);
  }

  const nowIso = new Date().toISOString();
  const indexedDocs: IndexedDocumentSummary[] = [];
  const skippedDocs: SkippedDocumentReport[] = [];
  const failedDocs: FailedDocumentReport[] = [];
  const allChunks: KnowledgeChunk[] = [];

  let publishedCount = 0;

  for (const doc of validation.manifest.documents) {
    // 3. Periksa status Published
    if (doc.status !== "Published") {
      const reason = `Status dokumen adalah "${doc.status}" (hanya "Published" yang diindeks).`;
      skippedDocs.push({
        documentId: doc.documentId,
        title: doc.title,
        status: doc.status,
        accessMode: doc.accessMode,
        reason,
      });
      indexedDocs.push({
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
        sourcePath: doc.sourcePath,
        description: doc.description,
        chunkCount: 0,
        tokenCount: 0,
        updatedAt: nowIso,
        processingState: "Skipped",
        processingNote: reason,
        ocrUsed: false,
      });
      console.log(`[SKIP ] ${doc.documentId} (${doc.status})`);
      continue;
    }

    publishedCount += 1;

    try {
      // 4, 5, 6. Ekstraksi, cleaning, dan pelestarian struktur dokumen
      const sourceFile = resolveSafeSourcePath(kbRoot, doc);
      const parsed = await parseDocumentFile(sourceFile, doc.format, {
        enableOcr,
        ocrRequired: doc.ocrRequired,
      });

      if (parsed.segments.length === 0 || parsed.cleanedTextLength === 0) {
        throw new Error("Teks hasil ekstraksi kosong.");
      }

      // 7. Chunking (~700 token, overlap ~100 token)
      const baseChunks = chunkDocumentSegments(doc, parsed.segments, {
        targetTokens: DEFAULT_TARGET_CHUNK_TOKENS,
        overlapTokens: DEFAULT_OVERLAP_TOKENS,
      });

      if (baseChunks.length === 0) {
        throw new Error("Tidak ada chunk yang dihasilkan.");
      }

      console.log(
        `[BUILD] ${doc.documentId} (${doc.accessMode}) -> ${baseChunks.length} chunks, membuat embedding...`
      );

      // 8. Membuat embedding dengan gemini-embedding-001 (768 dims)
      let docTokens = 0;
      for (const baseChunk of baseChunks) {
        const embeddingInput = `${doc.title}\nNomor: ${doc.documentNumber}\nBagian: ${baseChunk.section}\n\n${baseChunk.content}`;
        const embedding = await embedWithRetry(embeddingInput);
        if (embedding.length !== GEMINI_EMBEDDING_DIMENSIONS) {
          throw new Error(
            `Dimensi embedding tidak sesuai: ${embedding.length} != ${GEMINI_EMBEDDING_DIMENSIONS}`
          );
        }

        allChunks.push({
          ...baseChunk,
          embedding,
        });
        docTokens += baseChunk.tokenEstimate;
        await sleep(120);
      }

      const warningText =
        parsed.warnings.length > 0 ? ` Catatan: ${parsed.warnings.join(" | ")}` : "";

      indexedDocs.push({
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
        sourcePath: doc.sourcePath,
        description: doc.description,
        chunkCount: baseChunks.length,
        tokenCount: docTokens,
        updatedAt: nowIso,
        processingState: "Indexed",
        processingNote: `Berhasil diindeks (${baseChunks.length} chunks, ~${docTokens} token).${warningText}`,
        ocrUsed: parsed.ocrUsed,
      });
    } catch (err) {
      const reason = (err as Error).message;
      failedDocs.push({
        documentId: doc.documentId,
        title: doc.title,
        sourcePath: doc.sourcePath,
        accessMode: doc.accessMode,
        reason,
      });
      indexedDocs.push({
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
        sourcePath: doc.sourcePath,
        description: doc.description,
        chunkCount: 0,
        tokenCount: 0,
        updatedAt: nowIso,
        processingState: "Failed",
        processingNote: `Gagal diproses: ${reason}`,
        ocrUsed: false,
      });
      console.error(`[FAIL ] ${doc.documentId}: ${reason}`);
    }
  }

  // 9. Hasilkan JSON index
  const indexPayload: KnowledgeIndex = {
    schemaVersion: "1.0.0",
    generatedAt: nowIso,
    embeddingModel: GEMINI_EMBEDDING_MODEL,
    embeddingDimensions: GEMINI_EMBEDDING_DIMENSIONS,
    chunkConfig: {
      targetTokens: DEFAULT_TARGET_CHUNK_TOKENS,
      overlapTokens: DEFAULT_OVERLAP_TOKENS,
    },
    stats: {
      totalManifestDocuments: validation.manifest.documents.length,
      publishedDocuments: publishedCount,
      indexedDocuments: indexedDocs.filter((d) => d.processingState === "Indexed").length,
      skippedDocuments: skippedDocs.length,
      failedDocuments: failedDocs.length,
      totalChunks: allChunks.length,
    },
    documents: indexedDocs,
    skipped: skippedDocs,
    failed: failedDocs,
    chunks: allChunks,
  };

  // 10. Validasi hasil akhir sebelum menulis
  const invalidChunks = indexPayload.chunks.filter(
    (c) => c.status !== "Published" || c.embedding.length !== GEMINI_EMBEDDING_DIMENSIONS
  );
  if (invalidChunks.length > 0) {
    console.error(`[ERROR] Validasi akhir gagal: ${invalidChunks.length} chunk tidak valid.`);
    process.exit(1);
  }

  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, JSON.stringify(indexPayload, null, 2), "utf8");

  // 11. Laporan akhir
  console.log("\n=== Laporan Pemrosesan Knowledge Base ===");
  console.log(`Total di manifest : ${indexPayload.stats.totalManifestDocuments}`);
  console.log(`Published         : ${indexPayload.stats.publishedDocuments}`);
  console.log(`Berhasil diindeks : ${indexPayload.stats.indexedDocuments}`);
  console.log(`Dilewati (non-pub): ${indexPayload.stats.skippedDocuments}`);
  console.log(`Gagal diproses    : ${indexPayload.stats.failedDocuments}`);
  console.log(`Total chunks      : ${indexPayload.stats.totalChunks}`);
  console.log(`Output index      : ${outputPath}`);

  if (failedDocs.length > 0) {
    console.error("\nDaftar dokumen gagal:");
    for (const f of failedDocs) {
      console.error(` - ${f.documentId}: ${f.reason}`);
    }
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Error fatal pada build-knowledge-base:", err);
  process.exit(1);
});
