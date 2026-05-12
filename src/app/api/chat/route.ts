import { NextRequest, NextResponse } from 'next/server';
import { generateEmbedding, generateAnswer } from '@/lib/gemini';

export const runtime = 'nodejs';
export const maxDuration = 60;

interface IncomingChunk {
  content: string;
  page_number: number;
  chunk_index: number;
  embedding: number[];
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom === 0 ? 0 : dot / denom;
}

export async function POST(request: NextRequest) {
  try {
    const { question, chunks } = (await request.json()) as {
      question?: string;
      chunks?: IncomingChunk[];
    };

    if (!question || !Array.isArray(chunks) || chunks.length === 0) {
      return NextResponse.json(
        { error: 'Question and chunks are required' },
        { status: 400 }
      );
    }

    let queryEmbedding: number[];
    try {
      queryEmbedding = await generateEmbedding(question);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Unknown embedding error';
      return NextResponse.json(
        { error: `Failed to embed question: ${message}` },
        { status: 502 }
      );
    }

    const scored = chunks
      .map((c) => ({
        content: c.content,
        page_number: c.page_number,
        similarity: cosineSimilarity(queryEmbedding, c.embedding),
      }))
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, 5);

    if (scored.length === 0 || scored[0].similarity <= 0) {
      const noContextAnswer =
        "I couldn't find relevant information in the document to answer your question. Please try rephrasing or asking about a different topic covered in the document.";
      return NextResponse.json({ answer: noContextAnswer, sources: [] });
    }

    let answer: string;
    try {
      answer = await generateAnswer(question, scored);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Unknown answer error';
      return NextResponse.json(
        { error: `Failed to generate answer: ${message}` },
        { status: 502 }
      );
    }

    const sources = scored.map((s) => ({
      page_number: s.page_number,
      content: s.content.slice(0, 200) + '...',
      similarity: s.similarity,
    }));

    return NextResponse.json({ answer, sources });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      { error: `Internal server error during chat: ${message}` },
      { status: 500 }
    );
  }
}
