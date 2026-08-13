export type DocType = "answer" | "article" | "pin";
export type JobKind = DocType | "user" | "question";
export type JobStatus = "queued" | "waiting" | "running" | "done" | "failed";

export interface ClassifyResult {
  ok: true;
  type: JobKind;
  sourceId: string;
  canonicalUrl: string;
}

export interface ClassifyError {
  ok: false;
  code: "empty" | "unsupported";
  message: string;
  hint: string;
}

export interface ExtractedPayload {
  url?: string;
  title?: string;
  author?: string;
  content?: string;
  contentHtml?: string;
  votes?: number;
  comments?: number;
  publishedAt?: string;
  type?: DocType;
}

export interface DocumentRecord {
  id: string;
  type: DocType;
  url: string;
  title: string;
  author: string;
  votes: number | null;
  comments: number | null;
  publishedAt: string | null;
  contentMd: string;
  excerpt: string;
  contentHash: string;
  sourceId: string;
  capturedAt: string;
  updatedAt: string;
  hasAssets: boolean;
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

export interface JobRecord {
  id: string;
  url: string;
  type: JobKind | null;
  status: JobStatus;
  error: string | null;
  hint: string | null;
  documentId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SessionInfo {
  hub: { ok: true; port: number; docs: number };
  collector: "dom";
}

export interface AnswerPayload {
  id?: string;
  author?: string;
  votes?: number;
  comments?: number;
  question_id?: string;
  question_title?: string;
  url?: string;
  created_at?: string;
  updated_at?: string;
  content?: string;
}

export interface ArticlePayload {
  title?: string;
  author?: string;
  publish_time?: string;
  status?: string;
  size?: string;
  saved?: string;
}
