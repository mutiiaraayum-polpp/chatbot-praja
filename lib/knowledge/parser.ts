import { execFile } from "child_process";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { promisify } from "util";
import ExcelJS from "exceljs";
import mammoth from "mammoth";
import type { DocumentFormat, ParsedDocumentResult, ParsedSegment } from "@/types/knowledge";

const execFileAsync = promisify(execFile);

export interface ParseOptions {
  enableOcr?: boolean;
  ocrRequired?: boolean;
}

export function cleanExtractedText(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000E-\u001F\u007F]/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function stripMarkdownFrontmatter(text: string): string {
  if (!text.startsWith("---\n") && !text.startsWith("---\r\n")) {
    return text;
  }
  const match = text.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n/);
  return match ? text.slice(match[0].length) : text;
}

const HEADING_OR_PASAL_REGEX =
  /^(#{1,4}\s+.+|(?:BAB\s+[IVXLC0-9]+(?:\s+[-–:]\s*.+)?)|(?:Pasal\s+\d+[A-Za-z]?(?:\s*[-–:]\s*.+)?)|(?:Bagian\s+(?:Kesatu|Kedua|Ketiga|Keempat|Kelima|\d+|[A-Z])(?:\s*[-–:]\s*.+)?))$/i;

const PAGE_MARKER_REGEX = /^(?:<!--\s*page:\s*(\d+)\s*-->|\[Halaman\s+(\d+)\]|Halaman\s+(\d+)\s+dari\s+\d+)$/i;

function segmentStructuredText(rawText: string, defaultSection = "Umum"): ParsedSegment[] {
  const cleaned = cleanExtractedText(rawText);
  if (!cleaned) return [];

  const lines = cleaned.split("\n");
  const segments: ParsedSegment[] = [];

  let currentPage: number | null = 1;
  let hasExplicitPages = false;
  let currentSection = defaultSection;
  let buffer: string[] = [];

  const flush = () => {
    const content = buffer.join("\n").trim();
    if (content) {
      segments.push({
        pageNumber: hasExplicitPages ? currentPage : null,
        section: currentSection,
        text: content,
      });
    }
    buffer = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();

    if (trimmed.includes("\f")) {
      const parts = line.split("\f");
      for (let i = 0; i < parts.length; i += 1) {
        if (parts[i].trim()) {
          buffer.push(parts[i]);
        }
        if (i < parts.length - 1) {
          flush();
          hasExplicitPages = true;
          currentPage = (currentPage ?? 1) + 1;
        }
      }
      continue;
    }

    const pageMatch = trimmed.match(PAGE_MARKER_REGEX);
    if (pageMatch) {
      const pageNum = Number(pageMatch[1] || pageMatch[2] || pageMatch[3]);
      if (Number.isFinite(pageNum) && pageNum > 0) {
        flush();
        hasExplicitPages = true;
        currentPage = pageNum;
        continue;
      }
    }

    const headingMatch = trimmed.match(HEADING_OR_PASAL_REGEX);
    if (headingMatch) {
      flush();
      currentSection = trimmed.replace(/^#{1,4}\s+/, "").trim();
      buffer.push(trimmed);
      continue;
    }

    buffer.push(line);
  }

  flush();
  return segments;
}

function parseMarkdown(rawBuffer: Buffer): ParsedDocumentResult {
  const raw = rawBuffer.toString("utf8");
  const withoutFrontmatter = stripMarkdownFrontmatter(raw);
  const segments = segmentStructuredText(withoutFrontmatter, "Dokumen Utama");
  const cleanedLen = segments.reduce((acc, s) => acc + s.text.length, 0);
  return {
    format: "md",
    rawTextLength: raw.length,
    cleanedTextLength: cleanedLen,
    segments,
    ocrUsed: false,
    warnings: [],
  };
}

function parsePlainText(rawBuffer: Buffer): ParsedDocumentResult {
  const raw = rawBuffer.toString("utf8");
  const segments = segmentStructuredText(raw, "Teks Utama");
  const cleanedLen = segments.reduce((acc, s) => acc + s.text.length, 0);
  return {
    format: "txt",
    rawTextLength: raw.length,
    cleanedTextLength: cleanedLen,
    segments,
    ocrUsed: false,
    warnings: [],
  };
}

async function runOfflinePdfOcr(filePath: string): Promise<{ text: string; warning?: string }> {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "praja-ocr-"));
  try {
    // Cek apakah pdftoppm (Poppler) tersedia untuk konversi halaman PDF ke PNG secara offline
    const prefix = path.join(tempDir, "page");
    await execFileAsync("pdftoppm", ["-png", "-r", "200", filePath, prefix], {
      timeout: 60_000,
    });

    const files = (await fs.readdir(tempDir))
      .filter((name) => name.endsWith(".png"))
      .sort();

    if (files.length === 0) {
      return { text: "", warning: "pdftoppm tidak menghasilkan gambar halaman." };
    }

    const { createWorker } = await import("tesseract.js");
    const worker = await createWorker("ind+eng");
    const pageTexts: string[] = [];

    try {
      for (let i = 0; i < files.length; i += 1) {
        const imgPath = path.join(tempDir, files[i]);
        const result = await worker.recognize(imgPath);
        pageTexts.push(`[Halaman ${i + 1}]\n${result.data.text}`);
      }
    } finally {
      await worker.terminate();
    }

    return { text: pageTexts.join("\n\n") };
  } catch (err) {
    return {
      text: "",
      warning: `OCR offline membutuhkan utilitas 'pdftoppm' (Poppler) + worker Tesseract. Detail: ${(err as Error).message}`,
    };
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}

interface PdfPageTextItem {
  str?: string;
}

interface PdfPageData {
  pageIndex: number;
  getTextContent: () => Promise<{ items: PdfPageTextItem[] }>;
}

async function parsePdf(
  filePath: string,
  rawBuffer: Buffer,
  options: ParseOptions
): Promise<ParsedDocumentResult> {
  const warnings: string[] = [];
  const pdfParseModule = await import("pdf-parse");
  const pdfParse = pdfParseModule.default;

  const perPageTexts: string[] = [];
  const data = await pdfParse(rawBuffer, {
    pagerender: async (pageData: PdfPageData) => {
      const textContent = await pageData.getTextContent();
      const strings = textContent.items.map((item) => item.str ?? "");
      const pageText = strings.join(" ").replace(/\s+/g, " ").trim();
      perPageTexts.push(`[Halaman ${pageData.pageIndex + 1}]\n${pageText}`);
      return pageText;
    },
  });

  let combinedText = perPageTexts.join("\n\n").trim() || data.text || "";
  let ocrUsed = false;

  const nonWhitespaceChars = combinedText.replace(/\[Halaman \d+\]|\s+/g, "").length;
  const needsOcr = options.ocrRequired || nonWhitespaceChars < 40;

  if (needsOcr) {
    if (options.enableOcr) {
      const ocrResult = await runOfflinePdfOcr(filePath);
      if (ocrResult.text.trim()) {
        combinedText = ocrResult.text;
        ocrUsed = true;
      } else if (ocrResult.warning) {
        warnings.push(ocrResult.warning);
      }
    } else {
      warnings.push(
        "PDF terdeteksi minim teks (kemungkinan hasil scan). Jalankan `npm run kb:extract -- --ocr` secara offline atau konversi ke Markdown."
      );
    }
  }

  const segments = segmentStructuredText(combinedText, "Dokumen PDF");
  const cleanedLen = segments.reduce((acc, s) => acc + s.text.length, 0);

  return {
    format: "pdf",
    rawTextLength: data.text?.length ?? 0,
    cleanedTextLength: cleanedLen,
    segments,
    ocrUsed,
    warnings,
  };
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

async function parseDocx(rawBuffer: Buffer): Promise<ParsedDocumentResult> {
  const htmlResult = await mammoth.convertToHtml({ buffer: rawBuffer });
  const warnings = htmlResult.messages
    .filter((m) => m.type === "warning")
    .map((m) => m.message);

  // Convert heading tags into Markdown-style headings so section metadata is preserved
  const markdownLike = decodeHtmlEntities(
    htmlResult.value
      .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, "\n# $1\n")
      .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, "\n## $1\n")
      .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, "\n### $1\n")
      .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "- $1\n")
      .replace(/<\/(p|tr|div|table)>/gi, "\n")
      .replace(/<td[^>]*>([\s\S]*?)<\/td>/gi, "$1 | ")
      .replace(/<th[^>]*>([\s\S]*?)<\/th>/gi, "$1 | ")
      .replace(/<[^>]+>/g, "")
  );

  const segments = segmentStructuredText(markdownLike, "Dokumen Word");
  const cleanedLen = segments.reduce((acc, s) => acc + s.text.length, 0);

  return {
    format: "docx",
    rawTextLength: htmlResult.value.length,
    cleanedTextLength: cleanedLen,
    segments,
    ocrUsed: false,
    warnings,
  };
}

function cellValueToString(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") {
    if ("text" in value && typeof value.text === "string") return value.text;
    if ("result" in value) return String(value.result ?? "");
    if (value instanceof Date) return value.toISOString().slice(0, 10);
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text).join("");
    }
  }
  return String(value);
}

async function parseXlsx(rawBuffer: Buffer): Promise<ParsedDocumentResult> {
  const workbook = new ExcelJS.Workbook();
  const arrayBuffer = rawBuffer.buffer.slice(
    rawBuffer.byteOffset,
    rawBuffer.byteOffset + rawBuffer.byteLength
  ) as ArrayBuffer;
  await workbook.xlsx.load(arrayBuffer);

  const segments: ParsedSegment[] = [];
  let rawLength = 0;

  workbook.eachSheet((worksheet) => {
    const lines: string[] = [];
    let headers: string[] = [];

    worksheet.eachRow((row, rowNumber) => {
      const values = (row.values as ExcelJS.CellValue[]).slice(1).map((v) => cellValueToString(v).trim());
      if (values.every((v) => v === "")) return;

      if (rowNumber === 1) {
        headers = values;
        lines.push(`Kolom: ${headers.filter(Boolean).join(" | ")}`);
        return;
      }

      if (headers.length > 0) {
        const pairs = values
          .map((cell, idx) => {
            if (!cell) return null;
            const colName = headers[idx] || `Kolom ${idx + 1}`;
            return `${colName}: ${cell}`;
          })
          .filter(Boolean);
        if (pairs.length > 0) {
          lines.push(`- ${pairs.join("; ")}`);
        }
      } else {
        lines.push(`- ${values.filter(Boolean).join(" | ")}`);
      }
    });

    const sheetText = cleanExtractedText(lines.join("\n"));
    rawLength += sheetText.length;
    if (sheetText) {
      segments.push({
        pageNumber: null,
        section: `Lembar Kerja: ${worksheet.name}`,
        text: sheetText,
      });
    }
  });

  const cleanedLen = segments.reduce((acc, s) => acc + s.text.length, 0);
  return {
    format: "xlsx",
    rawTextLength: rawLength,
    cleanedTextLength: cleanedLen,
    segments,
    ocrUsed: false,
    warnings: [],
  };
}

export async function parseDocumentFile(
  filePath: string,
  format: DocumentFormat,
  options: ParseOptions = {}
): Promise<ParsedDocumentResult> {
  const rawBuffer = await fs.readFile(filePath);

  switch (format) {
    case "md":
      return parseMarkdown(rawBuffer);
    case "txt":
      return parsePlainText(rawBuffer);
    case "pdf":
      return parsePdf(filePath, rawBuffer, options);
    case "docx":
      return parseDocx(rawBuffer);
    case "xlsx":
      return parseXlsx(rawBuffer);
    default:
      throw new Error(`Format dokumen tidak didukung: ${String(format)}`);
  }
}
