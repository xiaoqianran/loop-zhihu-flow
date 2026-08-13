import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { DocType, DocumentRecord, DocumentSummary, JobKind, JobRecord, JobStatus } from "./types.ts";

export function dataRoot(): string {
  return process.env.LOOP_ZHIHU_DATA || join(process.cwd(), "data");
}

export class Store {
  readonly db: Database;
  readonly root: string;

  constructor(root = dataRoot()) {
    this.root = root;
    mkdirSync(root, { recursive: true });
    mkdirSync(join(root, "docs"), { recursive: true });
    mkdirSync(join(root, "inbox"), { recursive: true });
    this.db = new Database(join(root, "loop-zhihu.db"));
    this.db.exec("PRAGMA journal_mode = WAL");
    this.db.exec("PRAGMA foreign_keys = ON");
    this.migrate();
  }

  private migrate() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS docs (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        url TEXT NOT NULL,
        title TEXT NOT NULL,
        author TEXT NOT NULL DEFAULT '',
        votes INTEGER,
        comments INTEGER,
        published_at TEXT,
        content_md TEXT NOT NULL,
        excerpt TEXT NOT NULL,
        content_hash TEXT NOT NULL,
        source_id TEXT NOT NULL,
        captured_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        has_assets INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS jobs (
        id TEXT PRIMARY KEY,
        url TEXT NOT NULL,
        type TEXT,
        status TEXT NOT NULL,
        error TEXT,
        hint TEXT,
        document_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_docs_captured ON docs(captured_at DESC);
      CREATE INDEX IF NOT EXISTS idx_jobs_created ON jobs(created_at DESC);
    `);
  }

  countDocs(): number {
    const row = this.db.query("SELECT COUNT(*) AS n FROM docs").get() as { n: number };
    return row.n;
  }

  listDocs(limit = 80): DocumentSummary[] {
    const rows = this.db
      .query(
        `SELECT id, type, url, title, author, votes, comments, published_at, excerpt, captured_at, has_assets
         FROM docs ORDER BY captured_at DESC LIMIT ?`,
      )
      .all(limit) as Array<Record<string, unknown>>;
    return rows.map(toSummary);
  }

  getDoc(id: string): DocumentRecord | null {
    const row = this.db.query("SELECT * FROM docs WHERE id = ?").get(id) as Record<string, unknown> | null;
    return row ? toDoc(row) : null;
  }

  upsertDoc(doc: DocumentRecord): { changed: boolean } {
    const prev = this.getDoc(doc.id);
    if (prev && prev.contentHash === doc.contentHash) {
      return { changed: false };
    }
    this.db
      .query(
        `INSERT INTO docs (
          id, type, url, title, author, votes, comments, published_at,
          content_md, excerpt, content_hash, source_id, captured_at, updated_at, has_assets
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          type=excluded.type, url=excluded.url, title=excluded.title, author=excluded.author,
          votes=excluded.votes, comments=excluded.comments, published_at=excluded.published_at,
          content_md=excluded.content_md, excerpt=excluded.excerpt, content_hash=excluded.content_hash,
          source_id=excluded.source_id, updated_at=excluded.updated_at, has_assets=excluded.has_assets`,
      )
      .run(
        doc.id,
        doc.type,
        doc.url,
        doc.title,
        doc.author,
        doc.votes,
        doc.comments,
        doc.publishedAt,
        doc.contentMd,
        doc.excerpt,
        doc.contentHash,
        doc.sourceId,
        prev?.capturedAt ?? doc.capturedAt,
        doc.updatedAt,
        doc.hasAssets ? 1 : 0,
      );
    return { changed: true };
  }

  createJob(job: JobRecord): JobRecord {
    this.db
      .query(
        `INSERT INTO jobs (id, url, type, status, error, hint, document_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        job.id,
        job.url,
        job.type,
        job.status,
        job.error,
        job.hint,
        job.documentId,
        job.createdAt,
        job.updatedAt,
      );
    return job;
  }

  updateJob(
    id: string,
    patch: Partial<Pick<JobRecord, "type" | "status" | "error" | "hint" | "documentId">>,
  ): JobRecord | null {
    const cur = this.getJob(id);
    if (!cur) return null;
    const next: JobRecord = {
      ...cur,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    this.db
      .query(
        `UPDATE jobs SET type=?, status=?, error=?, hint=?, document_id=?, updated_at=? WHERE id=?`,
      )
      .run(next.type, next.status, next.error, next.hint, next.documentId, next.updatedAt, id);
    return next;
  }

  getJob(id: string): JobRecord | null {
    const row = this.db.query("SELECT * FROM jobs WHERE id = ?").get(id) as Record<string, unknown> | null;
    return row ? toJob(row) : null;
  }

  listJobs(limit = 40): JobRecord[] {
    const rows = this.db
      .query(`SELECT * FROM jobs ORDER BY created_at DESC LIMIT ?`)
      .all(limit) as Array<Record<string, unknown>>;
    return rows.map(toJob);
  }

  nextQueued(): JobRecord | null {
    const row = this.db
      .query(`SELECT * FROM jobs WHERE status = 'queued' ORDER BY created_at ASC LIMIT 1`)
      .get() as Record<string, unknown> | null;
    return row ? toJob(row) : null;
  }

  listWaiting(limit = 40): JobRecord[] {
    const rows = this.db
      .query(`SELECT * FROM jobs WHERE status = 'waiting' ORDER BY created_at DESC LIMIT ?`)
      .all(limit) as Array<Record<string, unknown>>;
    return rows.map(toJob);
  }

  finishWaitingByUrl(url: string, documentId: string) {
    this.db
      .query(
        `UPDATE jobs SET status = 'done', document_id = ?, hint = '已从当前页写入书架', updated_at = ?
         WHERE status = 'waiting' AND url = ?`,
      )
      .run(documentId, new Date().toISOString(), url);
  }

  hasActiveJob(): boolean {
    const row = this.db
      .query(`SELECT COUNT(*) AS n FROM jobs WHERE status IN ('running', 'waiting')`)
      .get() as { n: number };
    return row.n > 0;
  }

  docDir(id: string): string {
    return join(this.root, "docs", id);
  }

  inboxDir(jobId: string): string {
    return join(this.root, "inbox", jobId);
  }
}

function toDoc(row: Record<string, unknown>): DocumentRecord {
  return {
    id: String(row.id),
    type: row.type as DocType,
    url: String(row.url),
    title: String(row.title),
    author: String(row.author || ""),
    votes: row.votes == null ? null : Number(row.votes),
    comments: row.comments == null ? null : Number(row.comments),
    publishedAt: row.published_at ? String(row.published_at) : null,
    contentMd: String(row.content_md),
    excerpt: String(row.excerpt),
    contentHash: String(row.content_hash),
    sourceId: String(row.source_id),
    capturedAt: String(row.captured_at),
    updatedAt: String(row.updated_at),
    hasAssets: Boolean(row.has_assets),
  };
}

function toSummary(row: Record<string, unknown>): DocumentSummary {
  const d = toDoc({ ...row, content_md: "", content_hash: "", source_id: "", updated_at: row.captured_at });
  return {
    id: d.id,
    type: d.type,
    url: d.url,
    title: d.title,
    author: d.author,
    votes: d.votes,
    comments: d.comments,
    publishedAt: d.publishedAt,
    excerpt: String(row.excerpt || ""),
    capturedAt: d.capturedAt,
    hasAssets: d.hasAssets,
  };
}

function toJob(row: Record<string, unknown>): JobRecord {
  return {
    id: String(row.id),
    url: String(row.url),
    type: (row.type as JobKind) || null,
    status: row.status as JobStatus,
    error: row.error ? String(row.error) : null,
    hint: row.hint ? String(row.hint) : null,
    documentId: row.document_id ? String(row.document_id) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}
