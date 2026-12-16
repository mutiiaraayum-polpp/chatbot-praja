import "dotenv/config";
import dotenv from "dotenv";
import fs from "fs/promises";
import path from "path";
import { chunkDocumentSegments } from "../lib/knowledge/chunker";
import { loadAndValidateManifest, resolveSafeSourcePath } from "../lib/knowledge/manifest";
import { parseDocumentFile } from "../lib/knowledge/parser";
import { GEMINI_EMBEDDING_DIMENSIONS, GEMINI_EMBEDDING_MODEL } from "../lib/gemini/config";
import type { KnowledgeIndex } from "../types/knowledge";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

async function main() {
  const kbRoot = path.resolve(process.cwd(), "knowledge-base");
  const indexPath = path.resolve(process.cwd(), "src", "generated", "kb-index.json");

  console.log("=== PRAJA: Validasi Knowledge Base ===");

  const validation = await loadAndValidateManifest(kbRoot);
  for (const issue of validation.issues) {
    const prefix = issue.severity === "error" ? "[ERROR]" : "[WARN ]";
    const idTag = issue.documentId ? `(${issue.documentId}) ` : "";
    console.log(`${prefix} ${idTag}${issue.message}`);
  }

  if (!validation.valid || !validation.manifest) {
    console.error("\nValidasi manifest GAGAL. Perbaiki error di atas terlebih dahulu.");
    process.exit(1);
  }

  let parseErrors = 0;
  let publishedCount = 0;
  let estimatedTotalChunks = 0;

  for (const doc of validation.manifest.documents) {
    if (doc.status !== "Published") {
      continue;
    }
    publishedCount += 1;
    try {
      const sourceFile = resolveSafeSourcePath(kbRoot, doc);
      const parsed = await parseDocumentFile(sourceFile, doc.format, {
        enableOcr: false,
        ocrRequired: doc.ocrRequired,
      });

      if (parsed.segments.length === 0 || parsed.cleanedTextLength === 0) {
        console.error(`[ERROR] (${doc.documentId}) Tidak ada teks yang berhasil diekstrak.`);
        parseErrors += 1;
        continue;
      }

      const chunks = chunkDocumentSegments(doc, parsed.segments);
      if (chunks.length === 0) {
        console.error(`[ERROR] (${doc.documentId}) Chunking menghasilkan 0 chunk.`);
        parseErrors += 1;
        continue;
      }

      estimatedTotalChunks += chunks.length;
      console.log(
        `[VALID] ${doc.documentId} | ${doc.accessMode} | v${doc.version} | ${chunks.length} chunks`
      );
    } catch (err) {
      parseErrors += 1;
      console.error(`[ERROR] (${doc.documentId}) Gagal memproses: ${(err as Error).message}`);
    }
  }

  // Validasi index JSON yang sudah ada (jika sudah pernah di-build)
  try {
    const rawIndex = await fs.readFile(indexPath, "utf8");
    const index = JSON.parse(rawIndex) as KnowledgeIndex;
    const nonPublishedChunks = index.chunks.filter((c) => c.status !== "Published");
    const badDims = index.chunks.filter(
      (c) => c.embedding.length !== GEMINI_EMBEDDING_DIMENSIONS
    );

    console.log("\nPemeriksaan src/generated/kb-index.json:");
    console.log(` - Generated at : ${index.generatedAt}`);
    console.log(` - Model        : ${index.embeddingModel}`);
    console.log(` - Total chunks : ${index.chunks.length}`);

    if (index.embeddingModel !== GEMINI_EMBEDDING_MODEL) {
      console.warn(
        `[WARN ] Model embedding index (${index.embeddingModel}) berbeda dari konfigurasi (${GEMINI_EMBEDDING_MODEL}).`
      );
    }
    if (nonPublishedChunks.length > 0) {
      console.error(
        `[ERROR] Ditemukan ${nonPublishedChunks.length} chunk non-Published di dalam index!`
      );
      parseErrors += 1;
    }
    if (index.chunks.length > 0 && badDims.length > 0) {
      console.error(
        `[ERROR] Ditemukan ${badDims.length} chunk dengan dimensi embedding != ${GEMINI_EMBEDDING_DIMENSIONS}.`
      );
      parseErrors += 1;
    }
  } catch {
    console.log("\nCatatan: src/generated/kb-index.json belum ditemukan atau belum dibaca.");
  }

  console.log(
    `\nRingkasan: ${publishedCount} dokumen Published tervalidasi (${estimatedTotalChunks} estimasi chunks), ${parseErrors} error.`
  );

  if (parseErrors > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Error fatal saat validasi:", err);
  process.exit(1);
});
