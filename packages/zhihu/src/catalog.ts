export type CatalogJobStatus = "seen" | "queued" | "running" | "done" | "error";

export interface CatalogEntry {
  id: string;
  key: string;
  title: string;
  author: string;
  url: string;
  kind: string;
  status: CatalogJobStatus;
  seenAt: number;
}

export const CATALOG_CAP = 80;
export const DEFAULT_QUEUE_CONCURRENCY = 10;
export const MAX_QUEUE_CONCURRENCY = 10;

export function catalogKey(id: string): string {
  return `${String(id || "").trim()}:P1`;
}

export function upsertCatalogEntry(
  list: CatalogEntry[],
  incoming: Partial<CatalogEntry> & { id: string },
  cap = CATALOG_CAP,
): CatalogEntry[] {
  const id = String(incoming.id || "").trim();
  if (!id) return Array.isArray(list) ? list : [];
  const key = incoming.key || catalogKey(id);
  const current = Array.isArray(list) ? list.slice() : [];
  const existing = current.find((entry) => entry.id === id || entry.key === key);
  if (existing) {
    if (incoming.title) existing.title = String(incoming.title);
    if (incoming.author) existing.author = String(incoming.author);
    if (incoming.url) existing.url = String(incoming.url);
    if (incoming.kind) existing.kind = String(incoming.kind);
    if (incoming.status && incoming.status !== "seen") existing.status = incoming.status;
    return current;
  }
  current.push({
    id,
    key,
    title: String(incoming.title || id),
    author: String(incoming.author || ""),
    url: String(incoming.url || ""),
    kind: String(incoming.kind || "answer"),
    status: incoming.status || "seen",
    seenAt: Number(incoming.seenAt) || Date.now(),
  });
  return current.length > cap ? current.slice(current.length - cap) : current;
}

export function enqueueCatalogId(queue: string[], id: string): string[] {
  const next = String(id || "").trim();
  if (!next) return Array.isArray(queue) ? queue : [];
  const current = Array.isArray(queue) ? queue.slice() : [];
  if (current.includes(next)) return current;
  current.push(next);
  return current;
}

export function takeQueueBatch(
  queue: string[],
  inflight: number,
  limit: number,
): { take: string[]; rest: string[] } {
  const slots = Math.max(0, Math.floor(Number(limit) || 0) - Math.max(0, Math.floor(Number(inflight) || 0)));
  const current = Array.isArray(queue) ? queue : [];
  return { take: current.slice(0, slots), rest: current.slice(slots) };
}

export function clampQueueConcurrency(value: unknown, fallback = DEFAULT_QUEUE_CONCURRENCY): number {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.min(MAX_QUEUE_CONCURRENCY, n));
}

export function catalogStatusLabel(status: CatalogJobStatus | string): string {
  if (status === "queued") return "排队";
  if (status === "running") return "处理中";
  if (status === "done") return "已完成";
  if (status === "error") return "失败";
  return "已发现";
}

export function isCurrentCatalogEntry(entryId: string, displayKey: string): boolean {
  const id = String(entryId || "").trim();
  const key = String(displayKey || "").trim();
  if (!id || !key) return false;
  return key === catalogKey(id) || key === id || key.replace(/:P\d+$/i, "") === id;
}
