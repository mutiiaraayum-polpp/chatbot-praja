import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getDocumentDetailForUser } from "@/lib/knowledge/loader";
import { documentIdParamSchema } from "@/lib/security/validation";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const idValidation = documentIdParamSchema.safeParse(id);
  if (!idValidation.success) {
    return NextResponse.json(
      { error: "Format Document ID tidak valid." },
      { status: 400 }
    );
  }

  const user = await getCurrentUser();
  const detail = getDocumentDetailForUser(idValidation.data, user);

  if (!detail.authorized) {
    return NextResponse.json(
      { error: "Anda tidak memiliki izin untuk mengakses dokumen ini." },
      { status: user.authenticated ? 403 : 401 }
    );
  }

  if (!detail.document) {
    return NextResponse.json(
      { error: "Dokumen tidak ditemukan." },
      { status: 404 }
    );
  }

  return NextResponse.json({
    document: {
      documentId: detail.document.documentId,
      title: detail.document.title,
      category: detail.document.category,
      accessMode: detail.document.accessMode,
      documentNumber: detail.document.documentNumber,
      version: detail.document.version,
      effectiveDate: detail.document.effectiveDate,
      status: detail.document.status,
      unitKerja: detail.document.unitKerja,
      format: detail.document.format,
      description: detail.document.description,
      chunkCount: detail.document.chunkCount,
      tokenCount: detail.document.tokenCount,
      updatedAt: detail.document.updatedAt,
      processingState: detail.document.processingState,
      processingNote: detail.document.processingNote,
      ocrUsed: detail.document.ocrUsed,
    },
    chunks: detail.chunks,
  });
}
