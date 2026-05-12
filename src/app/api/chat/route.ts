import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { generateEmbedding, generateAnswer } from '@/lib/gemini';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { question, document_id } = await request.json();

    if (!question || !document_id) {
      return NextResponse.json(
        { error: 'Question and document_id are required' },
        { status: 400 }
      );
    }

    // Confirm the document belongs to this user; RLS would also block,
    // but checking up-front lets us return a clean 404.
    const { data: ownedDoc } = await supabase
      .from('documents')
      .select('id')
      .eq('id', document_id)
      .single();
    if (!ownedDoc) {
      return NextResponse.json({ error: 'Document not found' }, { status: 404 });
    }

    // 1. Generate embedding for the question
    let queryEmbedding: number[];
    try {
      queryEmbedding = await generateEmbedding(question);
    } catch (e) {
      console.error('Question embedding error:', e);
      const message = e instanceof Error ? e.message : 'Unknown embedding error';
      return NextResponse.json(
        { error: `Failed to embed question: ${message}` },
        { status: 502 }
      );
    }

    // 2. Perform similarity search via the RPC function
    const { data: matchedChunks, error: matchError } = await supabase.rpc(
      'match_document_chunks',
      {
        query_embedding: JSON.stringify(queryEmbedding),
        match_count: 5,
        filter_document_id: document_id,
      }
    );

    if (matchError) {
      console.error('Similarity search error:', matchError);
      return NextResponse.json(
        { error: `Failed to search document: ${matchError.message}` },
        { status: 500 }
      );
    }

    if (!matchedChunks || matchedChunks.length === 0) {
      // Save user message
      await supabase.from('chat_messages').insert({
        document_id,
        role: 'user',
        content: question,
        sources: [],
      });

      const noContextAnswer =
        "I couldn't find relevant information in the document to answer your question. Please try rephrasing or asking about a different topic covered in the document.";

      await supabase.from('chat_messages').insert({
        document_id,
        role: 'assistant',
        content: noContextAnswer,
        sources: [],
      });

      return NextResponse.json({
        answer: noContextAnswer,
        sources: [],
      });
    }

    // 3. Prepare context from matched chunks
    const context = matchedChunks.map(
      (chunk: { content: string; page_number: number; similarity: number }) => ({
        content: chunk.content,
        page_number: chunk.page_number,
        similarity: chunk.similarity,
      })
    );

    // 4. Generate answer using Gemini
    let answer: string;
    try {
      answer = await generateAnswer(question, context);
    } catch (e) {
      console.error('Answer generation error:', e);
      const message = e instanceof Error ? e.message : 'Unknown answer error';
      return NextResponse.json(
        { error: `Failed to generate answer: ${message}` },
        { status: 502 }
      );
    }

    // 5. Prepare sources for response
    const sources = matchedChunks.map(
      (chunk: { content: string; page_number: number; similarity: number }) => ({
        page_number: chunk.page_number,
        content: chunk.content.slice(0, 200) + '...',
        similarity: chunk.similarity,
      })
    );

    // 6. Save messages to database
    await supabase.from('chat_messages').insert({
      document_id,
      role: 'user',
      content: question,
      sources: [],
    });

    await supabase.from('chat_messages').insert({
      document_id,
      role: 'assistant',
      content: answer,
      sources,
    });

    return NextResponse.json({ answer, sources });
  } catch (error) {
    console.error('Chat error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      { error: `Internal server error during chat: ${message}` },
      { status: 500 }
    );
  }
}
