export type DocType = "answer" | "article" | "pin";
export type JobStatus = "queued" | "waiting" | "running" | "done" | "failed";

export interface SessionInfo {
  hub: { ok: true; port: number; docs: number };
  collector: "dom";
}

export interface JobRecord {
  id: string;
  url: string;
  type: string | null;
  status: JobStatus;
  error: string | null;
  hint: string | null;
  documentId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentSummary {
  id: string;
  type: DocType;
  url: string;
  title: string;
  author: string;
  votes: number | null;
  comments: number | null;
  publishedAt: string | null;
  excerpt: string;
  capturedAt: string;
  hasAssets: boolean;
}

export interface DocumentRecord extends DocumentSummary {
  contentMd: string;
  contentHash: string;
  sourceId: string;
  updatedAt: string;
}
