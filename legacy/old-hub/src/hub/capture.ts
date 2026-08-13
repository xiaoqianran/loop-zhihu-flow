import { createHash, randomUUID } from "node:crypto";
import { classifyUrl, documentIdFor } from "./classify.ts";
import { htmlToText } from "./html.ts";
import type { Store } from "./store.ts";
import type { DocumentRecord, ExtractedPayload, JobRecord } from "./types.ts";

export function enqueueCapture(store: Store, rawUrl: string, extracted?: ExtractedPayload): JobRecord {
  const now = new Date().toISOString();
  if (extracted && String(extracted.content || extracted.contentHtml || "").trim()) {
    const doc = ingestExtracted(extracted, rawUrl);
    const { changed } = store.upsertDoc(doc);
    store.finishWaitingByUrl(doc.url, doc.id);
    return store.createJob({
      id: `job_${randomUUID()}`,
      url: doc.url,
      type: doc.type,
      status: "done",
      error: null,
      hint: changed ? "已从当前页写入书架" : "这篇已经在书架里了",
      documentId: doc.id,
      createdAt: now,
      updatedAt: now,
    });
  }

  const classified = classifyUrl(rawUrl);
  if (!classified.ok) {
    return store.createJob({
      id: `job_${randomUUID()}`,
      url: rawUrl.trim(),
      type: null,
      status: "failed",
      error: classified.message,
      hint: classified.hint,
      documentId: null,
      createdAt: now,
      updatedAt: now,
    });
  }

  return store.createJob({
    id: `job_${randomUUID()}`,
    url: classified.canonicalUrl,
    type: classified.type,
    status: "waiting",
    error: null,
    hint: waitingHint(classified.type, classified.canonicalUrl),
    documentId: null,
    createdAt: now,
    updatedAt: now,
  });
}

export function ingestExtracted(extracted: ExtractedPayload, fallbackUrl: string): DocumentRecord {
  const url = String(extracted.url || fallbackUrl || "").trim();
  const classified = classifyUrl(url);
  const type =
    extracted.type ||
    (classified.ok && (classified.type === "article" || classified.type === "pin" || classified.type === "answer")
      ? classified.type
      : "answer");
  const sourceId = classified.ok ? classified.sourceId : sha256(url || extracted.title || "x").slice(0, 16);
  const content = String(extracted.content || htmlToText(extracted.contentHtml || "")).trim();
  if (!content) throw new Error("当前卡片没有正文。先点「阅读全文」再收。");
  const title = String(extracted.title || (type === "pin" ? "想法" : "知乎内容")).trim();
  const author = String(extracted.author || "").trim();
  const canonical = classified.ok ? classified.canonicalUrl : url;
  const md = formatMarkdown({
    title,
    author,
    votes: num(extracted.votes),
    comments: num(extracted.comments),
    url: canonical,
    createdAt: extracted.publishedAt || "",
    content,
  });
  const now = new Date().toISOString();
  return {
    id: documentIdFor(type, sourceId),
    type,
    url: canonical || `zhihu://${type}/${sourceId}`,
    title,
    author,
    votes: num(extracted.votes),
    comments: num(extracted.comments),
    publishedAt: extracted.publishedAt || null,
    contentMd: md,
    excerpt: excerptOf(content),
    contentHash: sha256(md),
    sourceId,
    capturedAt: now,
    updatedAt: now,
    hasAssets: false,
  };
}

function waitingHint(type: string, url: string): string {
  if (type === "user") {
    return `请打开用户主页，油猴会滚动并收回答/文章/想法：${url}`;
  }
  if (type === "question") {
    return `请打开这个问题页，点卡片上的「收进书架」，或用「收可见卡片」。`;
  }
  return `请在已登录的知乎里打开这个页面，点「收进书架」。`;
}

function formatMarkdown(input: {
  title: string;
  author: string;
  votes: number | null;
  comments: number | null;
  url: string;
  createdAt: string;
  content: string;
}): string {
  const meta = [
    input.author ? `> 作者：${input.author}` : "",
    input.votes != null ? `> 赞同：${input.votes}` : "",
    input.comments != null ? `> 评论：${input.comments}` : "",
    input.createdAt ? `> 时间：${input.createdAt}` : "",
    input.url ? `> 原文：[打开知乎](${input.url})` : "",
  ]
    .filter(Boolean)
    .join("\n");
  return `# ${input.title}\n\n${meta}\n\n---\n\n${input.content.trim()}\n`;
}

function excerptOf(text: string, n = 160): string {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length <= n ? t : `${t.slice(0, n)}…`;
}

function sha256(s: string): string {
  return createHash("sha256").update(s).digest("hex");
}

function num(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() && Number.isFinite(Number(v))) return Number(v);
  return null;
}
