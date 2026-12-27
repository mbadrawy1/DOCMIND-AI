# DocMind AI

DocMind AI is a document analysis app: sign in, upload PDFs, and chat with them. Text is chunked and embedded into Supabase (Postgres with vector search), and answers come from Google Gemini, grounded in the retrieved passages with page-level citations where the page can be resolved.

## How it works

1. **Upload** (`src/app/api/documents/upload/route.ts`): `pdf-parse` extracts the text page by page, with a custom renderer that keeps line breaks so headings and tables survive the extraction.
2. **Chunk** (`src/lib/chunker.ts`): each page is split into 1000-character chunks with 200 characters of overlap, and every chunk keeps its page number. Chunks under 20 characters are dropped.
3. **Embed** (`src/lib/gemini.ts`): `gemini-embedding-001` returns 768-dimension vectors. The model's default output is 3072 dimensions, so the code calls the REST endpoint directly and asks for a Matryoshka-truncated 768-dim vector that fits the `vector(768)` column.
4. **Store**: chunks, page numbers and embeddings sit in Supabase next to the document, behind Supabase auth.
5. **Ask** (`src/app/api/chat/route.ts`): the question is embedded, the nearest chunks are retrieved, and Gemini answers from them, citing the page numbers it used.

## Stack

Next.js (App Router) · TypeScript · Supabase (Postgres, vector search, auth) · Google Gemini · pdf-parse

## Run locally

```bash
npm install
npm run dev
```

Set `GOOGLE_GEMINI_API_KEY` and the Supabase URL and keys in your environment, then open [http://localhost:3000](http://localhost:3000).

## Notes

The chunker is deliberately simple: fixed-size windows with overlap rather than a semantic splitter, which is cheap and predictable but splits long tables. A page-aware layout splitter is the obvious next step.
