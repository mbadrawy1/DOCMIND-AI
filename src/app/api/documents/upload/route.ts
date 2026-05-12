import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { generateEmbedding, generateSummary } from '@/lib/gemini';
import { chunkDocument } from '@/lib/chunker';

export const runtime = 'nodejs';
export const maxDuration = 60;

/**
 * Extract text from PDF using pdf-parse.
 * We import the inner module (pdf-parse/lib/pdf-parse.js) directly to bypass
 * the package's index.js debug code, which tries to read a local test PDF
 * at module load time and breaks in serverless environments.
 *
 * The `pagerender` option lets us capture per-page text so chunks can keep
 * accurate page numbers.
 */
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

  // Fallback: if pagerender didn't capture anything (some PDFs), use the
  // overall text as a single page so downstream chunking still works.
  if (pages.length === 0 && data.text) {
    pages.push({ text: data.text, pageNumber: 1 });
  }

  return { text: data.text, numpages: data.numpages || pages.length, pages };
}

export async function POST(request: NextRequest) {
  let documentId: string | null = null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    if (!file.name.toLowerCase().endsWith('.pdf')) {
      return NextResponse.json({ error: 'Only PDF files are supported' }, { status: 400 });
    }

    // 1. Create document record (RLS allows because user_id = auth.uid()).
    const { data: document, error: insertError } = await supabase
      .from('documents')
      .insert({
        user_id: user.id,
        name: file.name,
        size: file.size,
        status: 'processing',
      })
      .select()
      .single();

    if (insertError || !document) {
      console.error('Insert error:', insertError);
      return NextResponse.json(
        { error: `Failed to create document record: ${insertError?.message ?? 'unknown'}` },
        { status: 500 }
      );
    }
    documentId = document.id;

    // 2. Parse PDF
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    let pdfData;
    try {
      pdfData = await extractTextFromPDF(buffer);
    } catch (e) {
      console.error('PDF parse error:', e);
      await supabase
        .from('documents')
        .update({ status: 'error' })
        .eq('id', document.id);
      const message = e instanceof Error ? e.message : 'Unknown PDF parse error';
      return NextResponse.json(
        { error: `Failed to parse PDF: ${message}` },
        { status: 400 }
      );
    }

    const pageCount = pdfData.numpages || 1;

    // 3. Chunk the document (pages already extracted per page)
    const chunks = chunkDocument(pdfData.pages);

    if (chunks.length === 0) {
      await supabase
        .from('documents')
        .update({ status: 'error' })
        .eq('id', document.id);
      return NextResponse.json({ error: 'No text content found in PDF' }, { status: 400 });
    }

    // 4. Generate embeddings and store chunks (in batches).
    // BATCH_SIZE is tuned so embeddings + insert finish well under the
    // Netlify Function timeout for typical short PDFs.
    const BATCH_SIZE = 10;
    let totalInserted = 0;
    for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
      const batch = chunks.slice(i, i + BATCH_SIZE);

      let embeddings: number[][];
      try {
        embeddings = await Promise.all(
          batch.map((chunk) => generateEmbedding(chunk.content))
        );
      } catch (e) {
        console.error('Embedding generation error:', e);
        await supabase
          .from('documents')
          .update({ status: 'error' })
          .eq('id', document.id);
        const message = e instanceof Error ? e.message : 'Unknown embedding error';
        return NextResponse.json(
          { error: `Failed to generate embeddings: ${message}` },
          { status: 502 }
        );
      }

      const chunkRecords = batch.map((chunk, idx) => ({
        document_id: document.id,
        content: chunk.content,
        page_number: chunk.page_number,
        chunk_index: chunk.chunk_index,
        embedding: JSON.stringify(embeddings[idx]),
        metadata: { page_number: chunk.page_number },
      }));

      const { error: chunkError } = await supabase
        .from('document_chunks')
        .insert(chunkRecords);

      if (chunkError) {
        console.error('Chunk insert error:', chunkError);
        await supabase
          .from('documents')
          .update({ status: 'error' })
          .eq('id', document.id);
        return NextResponse.json(
          { error: `Failed to store document chunks: ${chunkError.message}` },
          { status: 500 }
        );
      }
      totalInserted += chunkRecords.length;
    }

    // 5. Generate document summary (best-effort; never fatal)
    let summary = null;
    try {
      const summaryChunks = chunks.slice(0, 10).map((c) => ({
        content: c.content,
        page_number: c.page_number,
      }));
      const summaryText = await generateSummary(file.name, summaryChunks);

      const jsonMatch = summaryText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        summary = JSON.parse(jsonMatch[0]);
      }
    } catch (e) {
      console.error('Summary generation error:', e);
    }

    // 6. Update document status
    await supabase
      .from('documents')
      .update({
        status: 'ready',
        page_count: pageCount,
        updated_at: new Date().toISOString(),
      })
      .eq('id', document.id);

    // 7. Save summary as first assistant message
    if (summary) {
      await supabase.from('chat_messages').insert({
        document_id: document.id,
        role: 'assistant',
        content: JSON.stringify(summary),
        sources: [],
      });
    }

    return NextResponse.json({
      document: {
        ...document,
        status: 'ready',
        page_count: pageCount,
      },
      summary,
      chunks_count: totalInserted,
    });
  } catch (error) {
    console.error('Upload error:', error);
    if (documentId) {
      await supabase
        .from('documents')
        .update({ status: 'error' })
        .eq('id', documentId)
        .then(() => undefined, () => undefined);
    }
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      { error: `Internal server error during upload: ${message}` },
      { status: 500 }
    );
  }
}
