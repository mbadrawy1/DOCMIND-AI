# DocMind AI

**DocMind AI** is an intelligent document analysis app built with [Next.js](https://nextjs.org). You sign in, upload PDFs, and chat with your documents using retrieval-augmented generation (RAG): text is chunked and embedded, stored in [Supabase](https://supabase.com) (Postgres + vector search), and answers are generated with [Google Gemini](https://ai.google.dev/) grounded in the most relevant passages—with page-level citations when possible.

## Try it live

Open the deployed app to explore the full flow (sign in, upload, ask questions):

[https://docmind-ai-rag.netlify.app/](https://docmind-ai-rag.netlify.app/)

## Getting started (local)

Run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser. Configure Supabase and Gemini API credentials as required by your environment (see project env setup).

## Learn more

- [Next.js Documentation](https://nextjs.org/docs)
- [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying)

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to optimize and load [Geist](https://vercel.com/font).
