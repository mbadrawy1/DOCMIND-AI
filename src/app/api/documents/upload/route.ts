import { NextRequest, NextResponse } from 'next/server';
import { generateEmbedding, generateSummary } from '@/lib/gemini';
import { chunkDocument } from '@/lib/chunker';

export const runtime = 'nodejs';
export const maxDuration = 60;

async function extractTextFromPDF(
  buffer: Buffer
): Promise<{ text: string; numpages: number; pages: { text: string; pageNumber: number }[] }> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pdfParseMod = (await import('pdf-parse/lib/pdf-parse.js')) as any;
  const pdfParse = (pdfParseMod.default ?? pdfParseMod) as (
    data: Buffer,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    options?: { pagerender?: (pageData: any) => Promise<string> | string }
  ) => Promise<{ text: string; numpages: number }>;

  const pages: { text: string; pageNumber: number }[] = [];
  let pageCounter = 0;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const renderPage = async (pageData: any): Promise<string> => {
    pageCounter += 1;
    const pageNumber = pageCounter;
    const renderOptions = { normalizeWhitespace: true, disableCombineTextItems: false };
    const textContent = await pageData.getTextContent(renderOptions);

    let lastY: number | null = null;
    let pageText = '';
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for (const item of textContent.items as any[]) {
      const str: string = item.str ?? '';
      const y: number | undefined = item.transform?.[5];
      if (lastY !== null && y !== undefined && y !== lastY) {
        pageText += '\n';
      } else if (pageText.length > 0) {
        pageText += ' ';
      }
      pageText += str;
      if (y !== undefined) lastY = y;
    }

    pages.push({ text: pageText, pageNumber });
    return pageText;
  };

  const data = await pdfParse(buffer, { pagerender: renderPage });

  if (pages.length === 0 && data.text) {
    pages.push({ text: data.text, pageNumber: 1 });
  }

  return { text: data.text, numpages: data.numpages || pages.length, pages };
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    if (!file.name.toLowerCase().endsWith('.pdf')) {
      return NextResponse.json({ error: 'Only PDF files are supported' }, { status: 400 });
    }

    const documentId = crypto.randomUUID();
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    let pdfData;
    try {
      pdfData = await extractTextFromPDF(buffer);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Unknown PDF parse error';
      return NextResponse.json(
        { error: `Failed to parse PDF: ${message}` },
        { status: 400 }
      );
    }

    const pageCount = pdfData.numpages || 1;
    const chunks = chunkDocument(pdfData.pages);

    if (chunks.length === 0) {
      return NextResponse.json({ error: 'No text content found in PDF' }, { status: 400 });
    }

    const BATCH_SIZE = 10;
    const embeddedChunks: {
      content: string;
      page_number: number;
      chunk_index: number;
      embedding: number[];
    }[] = [];

    for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
      const batch = chunks.slice(i, i + BATCH_SIZE);
      let embeddings: number[][];
      try {
        embeddings = await Promise.all(batch.map((c) => generateEmbedding(c.content)));
      } catch (e) {
        const message = e instanceof Error ? e.message : 'Unknown embedding error';
        return NextResponse.json(
          { error: `Failed to generate embeddings: ${message}` },
          { status: 502 }
        );
      }
      batch.forEach((c, idx) =>
        embeddedChunks.push({
          content: c.content,
          page_number: c.page_number,
          chunk_index: c.chunk_index,
          embedding: embeddings[idx],
        })
      );
    }

    let summary: unknown = null;
    try {
      const summaryChunks = chunks.slice(0, 10).map((c) => ({
        content: c.content,
        page_number: c.page_number,
      }));
      const summaryText = await generateSummary(file.name, summaryChunks);
      const jsonMatch = summaryText.match(/\{[\s\S]*\}/);
      if (jsonMatch) summary = JSON.parse(jsonMatch[0]);
    } catch (e) {
      console.error('Summary generation error:', e);
    }

    const now = new Date().toISOString();
    const document = {
      id: documentId,
      name: file.name,
      size: file.size,
      page_count: pageCount,
      status: 'ready' as const,
      created_at: now,
      updated_at: now,
    };

    return NextResponse.json({
      document,
      summary,
      chunks: embeddedChunks,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      { error: `Internal server error during upload: ${message}` },
      { status: 500 }
    );
  }
}
