// Database row types. The actual Supabase clients live in
// `@/lib/supabase/server` (route handlers, server components) and
// `@/lib/supabase/client` (client components) so each request carries
// the authenticated user's session and RLS works correctly.

export interface Document {
  id: string;
  user_id: string;
  name: string;
  size: number;
  page_count: number;
  status: 'processing' | 'ready' | 'error';
  created_at: string;
  updated_at: string;
}

export interface DocumentChunk {
  id: string;
  document_id: string;
  content: string;
  page_number: number;
  chunk_index: number;
  embedding: number[];
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface ChatMessage {
  id: string;
  document_id: string;
  role: 'user' | 'assistant';
  content: string;
  sources: Source[];
  created_at: string;
}

export interface Source {
  page_number: number;
  content: string;
  similarity: number;
}
