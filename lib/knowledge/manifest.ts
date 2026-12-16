import fs from "fs/promises";
import path from "path";
import { z } from "zod";
import type { KnowledgeManifest, ManifestDocumentEntry } from "@/types/knowledge";

export const manifestDocumentSchema = z.object({
  documentId: z
    .string()
    .trim()
    .regex(/^[A-Z0-9_-]{3,40}$/, "documentId harus huruf kapital/angka/dash/underscore (3-40 karakter)."),
  title: z.string().trim().min(3, "Judul dokumen minimal 3 karakter."),
  category: z.enum(["sop", "regulasi", "administrasi", "template", "pelayanan", "faq"]),
  accessMode: z.enum(["PUBLIC", "INTERNAL"]),
  documentNumber: z.string().trim().min(2, "Nomor dokumen wajib diisi."),
  version: z.string().trim().min(1, "Versi dokumen wajib diisi."),
  effectiveDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal berlaku harus berformat YYYY-MM-DD."),
  status: z.enum(["Published", "Draft", "Archived"]),
  unitKerja: z.string().trim().min(2, "Unit kerja wajib diisi."),
  sourcePath: z.string().trim().min(3, "sourcePath wajib diisi."),
  format: z.enum(["md", "txt", "pdf", "docx", "xlsx"]),
  description: z.string().trim().optional(),
  ocrRequired: z.boolean().optional(),
});

export const manifestSchema = z.object({
  manifestVersion: z.string().trim().min(1),
  updatedAt: z.string().trim().min(1),
  documents: z.array(manifestDocumentSchema).min(1, "Manifest harus memiliki minimal 1 dokumen."),
});

export interface ManifestValidationIssue {
  documentId?: string;
  severity: "error" | "warning";
  message: string;
}

export interface ManifestValidationResult {
  valid: boolean;
  manifest: KnowledgeManifest | null;
  issues: ManifestValidationIssue[];
}

export async function loadAndValidateManifest(
  kbRootDir: string
): Promise<ManifestValidationResult> {
  const manifestPath = path.join(kbRootDir, "manifest.json");
  const issues: ManifestValidationIssue[] = [];

  let rawText: string;
  try {
    rawText = await fs.readFile(manifestPath, "utf8");
  } catch (err) {
    issues.push({
      severity: "error",
      message: `Gagal membaca manifest.json di ${manifestPath}: ${(err as Error).message}`,
    });
    return { valid: false, manifest: null, issues };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch (err) {
    issues.push({
      severity: "error",
      message: `manifest.json bukan JSON valid: ${(err as Error).message}`,
    });
    return { valid: false, manifest: null, issues };
  }

  const zodResult = manifestSchema.safeParse(parsedJson);
  if (!zodResult.success) {
    for (const issue of zodResult.error.issues) {
      issues.push({
        severity: "error",
        message: `Schema manifest (${issue.path.join(".")}): ${issue.message}`,
      });
    }
    return { valid: false, manifest: null, issues };
  }

  const manifest: KnowledgeManifest = zodResult.data;
  const seenIds = new Set<string>();

  for (const doc of manifest.documents) {
    if (seenIds.has(doc.documentId)) {
      issues.push({
        documentId: doc.documentId,
        severity: "error",
        message: `Duplicate documentId "${doc.documentId}" ditemukan di manifest.`,
      });
    }
    seenIds.add(doc.documentId);

    const normalizedSource = doc.sourcePath.replace(/\\/g, "/");
    const expectedPrefix = doc.accessMode === "INTERNAL" ? "internal/" : "public/";
    if (!normalizedSource.startsWith(expectedPrefix)) {
      issues.push({
        documentId: doc.documentId,
        severity: "error",
        message: `accessMode "${doc.accessMode}" mewajibkan sourcePath diawali "${expectedPrefix}", ditemukan "${doc.sourcePath}".`,
      });
    }

    const ext = path.extname(normalizedSource).toLowerCase().replace(".", "");
    if (ext !== doc.format) {
      issues.push({
        documentId: doc.documentId,
        severity: "error",
        message: `Ekstensi file (.${ext}) tidak sesuai dengan format "${doc.format}".`,
      });
    }

    const absFile = path.resolve(kbRootDir, doc.sourcePath);
    if (!absFile.startsWith(path.resolve(kbRootDir))) {
      issues.push({
        documentId: doc.documentId,
        severity: "error",
        message: `Path traversal terdeteksi pada sourcePath "${doc.sourcePath}".`,
      });
      continue;
    }

    try {
      const stat = await fs.stat(absFile);
      if (!stat.isFile()) {
        issues.push({
          documentId: doc.documentId,
          severity: "error",
          message: `sourcePath bukan file reguler: ${doc.sourcePath}`,
        });
      }
    } catch {
      issues.push({
        documentId: doc.documentId,
        severity: "error",
        message: `File sumber tidak ditemukan: ${doc.sourcePath}`,
      });
    }

    if (doc.status !== "Published") {
      issues.push({
        documentId: doc.documentId,
        severity: "warning",
        message: `Dokumen berstatus "${doc.status}" dan tidak akan diindeks untuk RAG aktif.`,
      });
    }
  }

  const hasErrors = issues.some((item) => item.severity === "error");
  return {
    valid: !hasErrors,
    manifest,
    issues,
  };
}

export function resolveSafeSourcePath(
  kbRootDir: string,
  entry: ManifestDocumentEntry
): string {
  const resolvedRoot = path.resolve(kbRootDir);
  const resolvedFile = path.resolve(resolvedRoot, entry.sourcePath);
  if (!resolvedFile.startsWith(resolvedRoot + path.sep)) {
    throw new Error(`Akses path di luar knowledge-base ditolak untuk ${entry.documentId}`);
  }
  return resolvedFile;
}
