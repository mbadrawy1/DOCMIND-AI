import { GoogleGenerativeAI, GenerativeModel } from '@google/generative-ai';

const apiKey = process.env.GOOGLE_GEMINI_API_KEY!;
const genAI = new GoogleGenerativeAI(apiKey);

const EMBED_MODEL = 'gemini-embedding-001';
const EMBED_DIMENSIONS = 768;

/**
 * Generate embeddings via the REST API.
 *
 * The npm SDK's `EmbedContentRequest` type does not yet expose
 * `outputDimensionality`, but `gemini-embedding-001` returns 3072-dim
 * vectors by default. Our `document_chunks.embedding` column is
 * `vector(768)`, so we call the REST endpoint directly to request a
 * 768-dim Matryoshka-truncated vector that fits the schema.
 */
export async function generateEmbedding(text: string): Promise<number[]> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${EMBED_MODEL}:embedContent?key=${apiKey}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      content: { parts: [{ text }] },
      outputDimensionality: EMBED_DIMENSIONS,
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Gemini embedding HTTP ${res.status}: ${body.slice(0, 500)}`);
  }

  const json = (await res.json()) as { embedding?: { values?: number[] } };
  const values = json.embedding?.values;
  if (!Array.isArray(values) || values.length === 0) {
    throw new Error('Gemini embedding response missing values');
  }
  return values;
}

export async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  return Promise.all(texts.map((t) => generateEmbedding(t)));
}

// `gemini-2.0-flash` was removed from the Gemini API free tier (quota: 0).
// We use a chain of free-tier models so that overload (503) on one falls
// back to the next: 2.5-flash → 2.5-flash-lite → flash-latest → flash-lite-latest.
const CHAT_MODEL_CHAIN = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
];

/**
 * Get the Gemini generative model for chat/answer generation.
 */
export function getGenerativeModel(model: string = CHAT_MODEL_CHAIN[0]): GenerativeModel {
  return genAI.getGenerativeModel({ model });
}

/**
 * True for Gemini errors that are transient (overload, rate limit, gateway).
 */
function isTransientGeminiError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err ?? '');
  return /\b(429|500|502|503|504)\b/.test(message) || /UNAVAILABLE|overloaded|high demand/i.test(message);
}

/**
 * Sleep helper used between retries.
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Generate content with retries and automatic fallback through the model
 * chain. The Gemini free tier returns 503 "high demand" frequently, so a
 * single attempt isn't enough for a reliable UX.
 */
async function generateContentResilient(prompt: string): Promise<string> {
  let lastError: unknown = null;

  for (const modelName of CHAT_MODEL_CHAIN) {
    const model = getGenerativeModel(modelName);

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const result = await model.generateContent(prompt);
        return result.response.text();
      } catch (err) {
        lastError = err;
        if (!isTransientGeminiError(err)) {
          throw err;
        }
        // Brief backoff before retry/fallback.
        await sleep(400 * (attempt + 1));
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('All Gemini chat models are currently unavailable');
}

/**
 * Generate an answer to a question using context from retrieved document chunks.
 */
export async function generateAnswer(
  question: string,
  context: { content: string; page_number: number }[]
): Promise<string> {
  const contextText = context
    .map((chunk, i) => `[Source ${i + 1} - Page ${chunk.page_number}]\n${chunk.content}`)
    .join('\n\n---\n\n');

  const prompt = `You are DocMind AI, an intelligent document analysis assistant. You answer questions based ONLY on the provided document context. If the answer cannot be found in the context, say so clearly.

DOCUMENT CONTEXT:
${contextText}

USER QUESTION:
${question}

INSTRUCTIONS:
- Answer the question based strictly on the provided document context.
- Reference specific pages when citing information (e.g., "Based on page 4...").
- If quoting directly from the document, use blockquotes.
- Be thorough but concise.
- If the context doesn't contain enough information to answer, clearly state that.
- Format your response using markdown for readability.`;

  return generateContentResilient(prompt);
}

/**
 * Generate a document summary from the first few chunks.
 */
export async function generateSummary(
  documentName: string,
  chunks: { content: string; page_number: number }[]
): Promise<string> {
  const contextText = chunks
    .slice(0, 10)
    .map((chunk) => chunk.content)
    .join('\n\n');

  const prompt = `You are DocMind AI. Analyze the following document excerpts from "${documentName}" and provide a structured summary.

DOCUMENT CONTENT:
${contextText}

Provide a JSON response with this exact structure:
{
  "summary": "A 1-2 sentence overview of the document",
  "keyFindings": [
    { "type": "positive|negative|warning|neutral", "text": "Finding description" }
  ],
  "suggestedQuestions": ["Question 1", "Question 2"]
}

Keep findings to 3-5 items. Keep suggested questions to 2-3 items. Make findings specific and actionable.`;

  return generateContentResilient(prompt);
}
