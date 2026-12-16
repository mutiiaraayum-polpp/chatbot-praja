export type AccessMode = "PUBLIC" | "INTERNAL";

export type DocumentStatus = "Published" | "Draft" | "Archived";

export type DocumentFormat = "md" | "txt" | "pdf" | "docx" | "xlsx";

export type DocumentCategory =
  | "sop"
  | "regulasi"
  | "administrasi"
  | "template"
  | "pelayanan"
  | "faq";

export interface ManifestDocumentEntry {
  documentId: string;
  title: string;
  category: DocumentCategory;
  accessMode: AccessMode;
  documentNumber: string;
  version: string;
  effectiveDate: string;
  status: DocumentStatus;
  unitKerja: string;
  sourcePath: string;
  format: DocumentFormat;
  description?: string;
  ocrRequired?: boolean;
}

export interface KnowledgeManifest {
  manifestVersion: string;
  updatedAt: string;
  documents: ManifestDocumentEntry[];
}

export interface ParsedSegment {
  pageNumber: number | null;
  section: string;
  text: string;
}

export interface ParsedDocumentResult {
  format: DocumentFormat;
  rawTextLength: number;
  cleanedTextLength: number;
  segments: ParsedSegment[];
  ocrUsed: boolean;
  warnings: string[];
}

export interface KnowledgeChunk {
  chunkId: string;
  documentId: string;
  title: string;
  category: DocumentCategory;
  accessMode: AccessMode;
  documentNumber: string;
  version: string;
  effectiveDate: string;
  status: DocumentStatus;
  unitKerja: string;
  pageNumber: number | null;
  section: string;
  chunkIndex: number;
  tokenEstimate: number;
  content: string;
  embedding: number[];
}

export interface IndexedDocumentSummary {
  documentId: string;
  title: string;
  category: DocumentCategory;
  accessMode: AccessMode;
  documentNumber: string;
  version: string;
  effectiveDate: string;
  status: DocumentStatus;
  unitKerja: string;
  format: DocumentFormat;
  sourcePath: string;
  description?: string;
  chunkCount: number;
  tokenCount: number;
  updatedAt: string;
  processingState: "Indexed" | "Skipped" | "Failed";
  processingNote: string;
  ocrUsed: boolean;
}

export interface FailedDocumentReport {
  documentId: string;
  title: string;
  sourcePath: string;
  accessMode: AccessMode;
  reason: string;
}

export interface SkippedDocumentReport {
  documentId: string;
  title: string;
  status: DocumentStatus;
  accessMode: AccessMode;
  reason: string;
}

export interface KnowledgeIndex {
  schemaVersion: string;
  generatedAt: string;
  embeddingModel: string;
  embeddingDimensions: number;
  chunkConfig: {
    targetTokens: number;
    overlapTokens: number;
  };
  stats: {
    totalManifestDocuments: number;
    publishedDocuments: number;
    indexedDocuments: number;
    skippedDocuments: number;
    failedDocuments: number;
    totalChunks: number;
  };
  documents: IndexedDocumentSummary[];
  skipped: SkippedDocumentReport[];
  failed: FailedDocumentReport[];
  chunks: KnowledgeChunk[];
}
