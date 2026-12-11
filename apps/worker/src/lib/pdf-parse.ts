import { PDFParse } from "pdf-parse";
import { RetryableError } from "@repo/embeddings";
import type { TableRows } from "./tables";

export type ParsedPage = {
  pageNumber: number;
  text: string;
  tables: TableRows[];
};

export const pdfParser = async (buffer: Buffer) => {
  try {
    const parsingTool = new PDFParse({
      data: buffer,
    });

    try {
      const textContent = await parsingTool.getText();
      const tableContent = await parsingTool.getTable().catch((error) => {
        console.warn(
          "Table extraction failed, continuing without tables",
          error,
        );
        return null;
      });

      const tablesByPage = new Map(
        (tableContent?.pages ?? []).map((page) => [page.num, page.tables]),
      );

      const pages: ParsedPage[] = textContent.pages.map((page) => ({
        pageNumber: page.num,
        text: page.text,
        tables: tablesByPage.get(page.num) ?? [],
      }));

      return { pages };
    } finally {
      await parsingTool.destroy();
    }
  } catch (error) {
    throw new RetryableError("PDF_PARSE_FAILED", "PDF Parsing failed", {
      cause: error,
    });
  }
};

export const cleanText = (text: string) => {
  return text
    .replace(/\u0000/g, "")
    .replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, "")
    .replace(/\r/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
};
