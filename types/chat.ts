import type { AccessMode, DocumentCategory, DocumentStatus } from "./knowledge";

export type UserRole = "GUEST" | "ASN" | "ADMIN";

export interface AuthUser {
  username: string;
  role: UserRole;
  authenticated: boolean;
}

export interface ChatHistoryTurn {
  role: "user" | "assistant";
  content: string;
}

export interface ChatRequestBody {
  question: string;
  mode: AccessMode;
  category?: DocumentCategory | "all";
  history?: ChatHistoryTurn[];
}

export interface ChatSourceReference {
  chunkId: string;
  documentId: string;
  title: string;
  documentNumber: string;
  version: string;
  effectiveDate: string;
  accessMode: AccessMode;
  category: DocumentCategory;
  unitKerja: string;
  pageNumber: number | null;
  section: string;
  similarityScore: number;
  excerpt: string;
}

export interface ChatResponseBody {
  answer: string;
  mode: AccessMode;
  found: boolean;
  sources: ChatSourceReference[];
  indexGeneratedAt: string;
  model: string;
}

export interface PublicDocumentDTO {
  documentId: string;
  title: string;
  category: DocumentCategory;
  accessMode: AccessMode;
  documentNumber: string;
  version: string;
  effectiveDate: string;
  status: DocumentStatus;
  unitKerja: string;
  format: string;
  description?: string;
  chunkCount: number;
  tokenCount: number;
  updatedAt: string;
  processingState: "Indexed" | "Skipped" | "Failed";
  processingNote: string;
  ocrUsed: boolean;
}
