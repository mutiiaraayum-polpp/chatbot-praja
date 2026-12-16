import { classifyGeminiError, createGeminiClient, GeminiServiceError } from "@/lib/gemini/client";
import {
  GEMINI_EMBEDDING_DIMENSIONS,
  GEMINI_EMBEDDING_MODEL,
} from "@/lib/gemini/config";

export async function generateQueryEmbedding(query: string): Promise<number[]> {
  const ai = createGeminiClient();

  try {
    const response = await ai.models.embedContent({
      model: GEMINI_EMBEDDING_MODEL,
      contents: query,
      config: {
        taskType: "RETRIEVAL_QUERY",
        outputDimensionality: GEMINI_EMBEDDING_DIMENSIONS,
      },
    });

    const values = response.embeddings?.[0]?.values;
    if (!values || values.length !== GEMINI_EMBEDDING_DIMENSIONS) {
      throw new GeminiServiceError(
        "Dimensi embedding pertanyaan tidak valid dari Gemini API.",
        "INVALID_RESPONSE",
        502
      );
    }

    return values;
  } catch (err) {
    throw classifyGeminiError(err);
  }
}

export async function generateDocumentEmbedding(text: string): Promise<number[]> {
  const ai = createGeminiClient();

  try {
    const response = await ai.models.embedContent({
      model: GEMINI_EMBEDDING_MODEL,
      contents: text,
      config: {
        taskType: "RETRIEVAL_DOCUMENT",
        outputDimensionality: GEMINI_EMBEDDING_DIMENSIONS,
      },
    });

    const values = response.embeddings?.[0]?.values;
    if (!values || values.length !== GEMINI_EMBEDDING_DIMENSIONS) {
      throw new GeminiServiceError(
        "Dimensi embedding dokumen tidak valid dari Gemini API.",
        "INVALID_RESPONSE",
        502
      );
    }

    return values;
  } catch (err) {
    throw classifyGeminiError(err);
  }
}
