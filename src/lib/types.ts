export interface Document {
  id: string;
  name: string;
  size: number;
  page_count: number;
  status: 'processing' | 'ready' | 'error';
  created_at: string;
  updated_at: string;
}

export interface DocumentChunk {
  content: string;
  page_number: number;
  chunk_index: number;
  embedding: number[];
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
