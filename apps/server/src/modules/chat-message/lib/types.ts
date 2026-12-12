export type Citation = {
  index: number;
  documentId: string;
  originalName: string;
  version: number;
  pageNumber: number | null;
  snippet: string;
};

export interface ChunkCandidate {
  id: string;
  documentId: string;
  originalName: string;
  version: number;
  pageNumber: number | null;
  content: string;
  chunkIndex: number;
  distance: number;
}
