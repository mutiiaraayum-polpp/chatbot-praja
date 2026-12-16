import type {
  KnowledgeChunk,
  ManifestDocumentEntry,
  ParsedSegment,
} from "@/types/knowledge";

export const DEFAULT_TARGET_CHUNK_TOKENS = 700;
export const DEFAULT_OVERLAP_TOKENS = 100;

export function estimateTokens(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
  // Kalibrasi teks campuran Indonesia/resmi: ~1.35 token per kata, minimal berdasarkan panjang karakter/4
  return Math.max(Math.ceil(wordCount * 1.35), Math.ceil(trimmed.length / 4.2));
}

function splitParagraphIntoUnits(paragraph: string, maxTokens: number): string[] {
  if (estimateTokens(paragraph) <= maxTokens) {
    return [paragraph];
  }

  const sentences = paragraph.split(/(?<=[.!?])\s+/);
  const units: string[] = [];
  let current = "";

  for (const sentence of sentences) {
    const candidate = current ? `${current} ${sentence}` : sentence;
    if (estimateTokens(candidate) > maxTokens && current) {
      units.push(current.trim());
      current = sentence;
    } else if (estimateTokens(sentence) > maxTokens) {
      // Fallback hard split for exceptionally long unpunctuated blocks
      const approxChars = maxTokens * 3;
      for (let i = 0; i < sentence.length; i += approxChars) {
        units.push(sentence.slice(i, i + approxChars).trim());
      }
      current = "";
    } else {
      current = candidate;
    }
  }

  if (current.trim()) {
    units.push(current.trim());
  }

  return units;
}

function takeTailOverlap(text: string, overlapTokens: number): string {
  if (overlapTokens <= 0) return "";
  const words = text.trim().split(/\s+/).filter(Boolean);
  const targetWords = Math.max(10, Math.floor(overlapTokens / 1.35));
  if (words.length <= targetWords) return text.trim();
  return words.slice(-targetWords).join(" ");
}

export function chunkDocumentSegments(
  entry: ManifestDocumentEntry,
  segments: ParsedSegment[],
  options?: { targetTokens?: number; overlapTokens?: number }
): Omit<KnowledgeChunk, "embedding">[] {
  const targetTokens = options?.targetTokens ?? DEFAULT_TARGET_CHUNK_TOKENS;
  const overlapTokens = options?.overlapTokens ?? DEFAULT_OVERLAP_TOKENS;

  const chunks: Omit<KnowledgeChunk, "embedding">[] = [];
  let chunkIndex = 0;

  let activeText = "";
  let activePage: number | null = null;
  let activeSection = "Umum";

  const pushChunk = (content: string, pageNumber: number | null, section: string) => {
    const trimmed = content.trim();
    if (!trimmed) return;

    chunks.push({
      chunkId: `${entry.documentId}#C${String(chunkIndex + 1).padStart(3, "0")}`,
      documentId: entry.documentId,
      title: entry.title,
      category: entry.category,
      accessMode: entry.accessMode,
      documentNumber: entry.documentNumber,
      version: entry.version,
      effectiveDate: entry.effectiveDate,
      status: entry.status,
      unitKerja: entry.unitKerja,
      pageNumber,
      section,
      chunkIndex,
      tokenEstimate: estimateTokens(trimmed),
      content: trimmed,
    });
    chunkIndex += 1;
  };

  for (const segment of segments) {
    const paragraphs = segment.text
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    const units = paragraphs.flatMap((p) => splitParagraphIntoUnits(p, targetTokens));

    for (const unit of units) {
      if (!activeText) {
        activeText = unit;
        activePage = segment.pageNumber;
        activeSection = segment.section;
        continue;
      }

      const candidate = `${activeText}\n\n${unit}`;
      if (estimateTokens(candidate) <= targetTokens) {
        activeText = candidate;
        if (activePage === null && segment.pageNumber !== null) {
          activePage = segment.pageNumber;
        }
        // Pertahankan section terbaru jika chunk melintasi batas bagian
        if (segment.section && !activeSection.includes(segment.section)) {
          activeSection = `${activeSection} / ${segment.section}`.slice(0, 140);
        }
      } else {
        pushChunk(activeText, activePage, activeSection);
        const overlap = takeTailOverlap(activeText, overlapTokens);
        activeText = overlap ? `${overlap}\n\n${unit}` : unit;
        activePage = segment.pageNumber;
        activeSection = segment.section;
      }
    }
  }

  if (activeText.trim()) {
    pushChunk(activeText, activePage, activeSection);
  }

  return chunks;
}
