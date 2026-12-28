import { extractText } from "unpdf";

const ALLOWED_EXTENSIONS = new Set([".txt", ".md", ".pdf"]);

export function getAllowedFileExtension(filename: string): ".txt" | ".md" | ".pdf" | null {
  const lower = filename.trim().toLowerCase();
  for (const ext of ALLOWED_EXTENSIONS) {
    if (lower.endsWith(ext)) {
      return ext as ".txt" | ".md" | ".pdf";
    }
  }
  return null;
}

export async function extractDocumentText(params: {
  buffer: Uint8Array;
  filename: string;
  mimeType?: string;
}): Promise<string> {
  const ext = getAllowedFileExtension(params.filename);
  if (!ext) {
    throw new Error("Only .txt, .md, and .pdf files are supported.");
  }

  if (ext === ".pdf") {
    const header = Buffer.from(params.buffer.slice(0, 5)).toString("ascii");
    if (header !== "%PDF-") {
      throw new Error("Invalid PDF file signature.");
    }
    const result = await extractText(new Uint8Array(params.buffer), {
      mergePages: true,
    });
    const text = Array.isArray(result.text)
      ? result.text.join("\n")
      : String(result.text ?? "");
    return text.replace(/\r\n/g, "\n").trim();
  }

  // Plain UTF-8 validation for .txt / .md
  const text = Buffer.from(params.buffer).toString("utf8");
  return text.replace(/\u0000/g, "").replace(/\r\n/g, "\n").trim();
}

export function chunkText(
  text: string,
  options?: {
    chunkSize?: number;
    overlap?: number;
    maxChunks?: number;
  }
): string[] {
  const normalized = text.trim();
  if (!normalized) return [];

  const chunkSize = Math.max(200, Math.min(4000, options?.chunkSize ?? 1000));
  const overlap = Math.max(0, Math.min(chunkSize - 50, options?.overlap ?? 200));
  const maxChunks = Math.max(1, Math.min(500, options?.maxChunks ?? 250));

  const chunks: string[] = [];
  let start = 0;

  while (start < normalized.length && chunks.length < maxChunks) {
    let end = Math.min(normalized.length, start + chunkSize);

    if (end < normalized.length) {
      const slice = normalized.slice(start, end);
      const paraBreak = slice.lastIndexOf("\n\n");
      const lineBreak = slice.lastIndexOf("\n");
      const spaceBreak = slice.lastIndexOf(" ");

      const candidate =
        paraBreak > chunkSize * 0.5
          ? paraBreak
          : lineBreak > chunkSize * 0.5
            ? lineBreak
            : spaceBreak > chunkSize * 0.6
              ? spaceBreak
              : -1;

      if (candidate > 0) {
        end = start + candidate;
      }
    }

    const piece = normalized.slice(start, end).trim();
    if (piece.length > 0) {
      chunks.push(piece);
    }

    if (end >= normalized.length) break;
    start = Math.max(start + 1, end - overlap);
  }

  return chunks;
}
