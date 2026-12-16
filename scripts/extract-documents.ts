import "dotenv/config";
import dotenv from "dotenv";
import fs from "fs/promises";
import path from "path";
import { loadAndValidateManifest, resolveSafeSourcePath } from "../lib/knowledge/manifest";
import { parseDocumentFile } from "../lib/knowledge/parser";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

async function main() {
  const enableOcr = process.argv.includes("--ocr");
  const kbRoot = path.resolve(process.cwd(), "knowledge-base");
  const cacheDir = path.resolve(process.cwd(), "scripts", ".cache", "extracted");

  console.log("=== PRAJA: Ekstraksi Dokumen Pengetahuan ===");
  console.log(`Mode OCR Offline: ${enableOcr ? "AKTIF" : "Nonaktif (gunakan --ocr untuk PDF scan)"}`);

  const validation = await loadAndValidateManifest(kbRoot);
  if (!validation.manifest) {
    console.error("Manifest tidak dapat dimuat:");
    for (const issue of validation.issues) {
      console.error(` - [${issue.severity.toUpperCase()}] ${issue.message}`);
    }
    process.exit(1);
  }

  await fs.mkdir(cacheDir, { recursive: true });

  let successCount = 0;
  let failCount = 0;

  for (const doc of validation.manifest.documents) {
    try {
      const sourceFile = resolveSafeSourcePath(kbRoot, doc);
      const parsed = await parseDocumentFile(sourceFile, doc.format, {
        enableOcr,
        ocrRequired: doc.ocrRequired,
      });

      const outPath = path.join(cacheDir, `${doc.documentId}.json`);
      await fs.writeFile(
        outPath,
        JSON.stringify(
          {
            documentId: doc.documentId,
            title: doc.title,
            status: doc.status,
            accessMode: doc.accessMode,
            extractedAt: new Date().toISOString(),
            ...parsed,
          },
          null,
          2
        ),
        "utf8"
      );

      console.log(
        `[OK] ${doc.documentId} (${doc.format.toUpperCase()}) -> ${parsed.segments.length} segmen, ${parsed.cleanedTextLength} karakter${parsed.ocrUsed ? " [OCR]" : ""}`
      );
      for (const warn of parsed.warnings) {
        console.warn(`     [PERINGATAN] ${warn}`);
      }
      successCount += 1;
    } catch (err) {
      failCount += 1;
      console.error(`[GAGAL] ${doc.documentId} (${doc.sourcePath}): ${(err as Error).message}`);
    }
  }

  console.log(`\nRingkasan Ekstraksi: ${successCount} berhasil, ${failCount} gagal.`);
  console.log(`Hasil ekstraksi sementara tersimpan di: ${cacheDir}`);

  if (failCount > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Error fatal saat ekstraksi dokumen:", err);
  process.exit(1);
});
