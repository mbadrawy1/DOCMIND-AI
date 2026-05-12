/**
 * Semantic text chunking utility.
 * Splits PDF text into meaningful chunks for embedding.
 */

interface ChunkResult {
  content: string;
  page_number: number;
  chunk_index: number;
}

const CHUNK_SIZE = 1000; // Target characters per chunk
const CHUNK_OVERLAP = 200; // Overlap between chunks

/**
 * Split text into chunks by page, then by semantic boundaries.
 */
export function chunkDocument(pages: { text: string; pageNumber: number }[]): ChunkResult[] {
  const allChunks: ChunkResult[] = [];
  let globalChunkIndex = 0;

  for (const page of pages) {
    const text = page.text.trim();
    if (!text) continue;

    const pageChunks = splitTextIntoChunks(text, CHUNK_SIZE, CHUNK_OVERLAP);

    for (const chunkText of pageChunks) {
      if (chunkText.trim().length < 20) continue; // Skip very small chunks
      
      allChunks.push({
        content: chunkText.trim(),
        page_number: page.pageNumber,
        chunk_index: globalChunkIndex++,
      });
    }
  }

  return allChunks;
}

/**
 * Splits text into chunks, trying to break at sentence boundaries.
 */
function splitTextIntoChunks(text: string, chunkSize: number, overlap: number): string[] {
  if (text.length <= chunkSize) {
    return [text];
  }

  const chunks: string[] = [];
  let start = 0;

  while (start < text.length) {
    let end = start + chunkSize;

    if (end >= text.length) {
      chunks.push(text.slice(start));
      break;
    }

    // Try to break at a sentence boundary
    const breakPoint = findSentenceBreak(text, end, start + Math.floor(chunkSize * 0.7));
    end = breakPoint || end;

    chunks.push(text.slice(start, end));
    start = end - overlap;

    // Prevent infinite loop
    if (start >= text.length - overlap) {
      if (end < text.length) {
        chunks.push(text.slice(end));
      }
      break;
    }
  }

  return chunks;
}

/**
 * Find the nearest sentence break (period, newline, etc.) before maxPos.
 */
function findSentenceBreak(text: string, pos: number, minPos: number): number | null {
  const breakChars = ['. ', '.\n', '?\n', '!\n', '? ', '! ', '\n\n', '\n'];

  let bestBreak: number | null = null;

  for (const breakChar of breakChars) {
    const idx = text.lastIndexOf(breakChar, pos);
    if (idx > minPos && (bestBreak === null || idx > bestBreak)) {
      bestBreak = idx + breakChar.length;
    }
  }

  return bestBreak;
}
