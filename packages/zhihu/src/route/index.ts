export type ZhihuContextType =
  | "video"
  | "selection"
  | "collection"
  | "favorite"
  | "user"
  | "search"
  | "unknown";

export interface ZhihuContext {
  type: ZhihuContextType;
  source: "auto" | "manual";
  bvid?: string;
  page?: number;
  mid?: string;
  season_id?: string;
  media_id?: string;
  keyword?: string;
  order?: string;
  note?: string;
}

export interface ZhihuPageHints {
  bvid?: string;
  mid?: string;
  season_id?: string;
  media_id?: string;
  keyword?: string;
  fromVideoPath?: boolean;
}

/** Bridge alias: product body still calls this `bvid`. Value is answer_/article_/pin_. */
export function extractBvid(text: string | null | undefined): string {
  if (!text) return "";
  const value = String(text).trim();
  if (!value) return "";
  const ready = value.match(/^(answer|article|pin)_(\d+)$/i);
  if (ready?.[1] && ready[2]) return `${ready[1].toLowerCase()}_${ready[2]}`;
  const answer = value.match(/\/answer\/(\d+)/i);
  if (answer) return `answer_${answer[1]}`;
  const pin = value.match(/\/pin\/(\d+)/i);
  if (pin) return `pin_${pin[1]}`;
  const article =
    value.match(/zhuanlan\.zhihu\.com\/p\/(\d+)/i) ||
    (/zhuanlan|article|\/p\/\d+/i.test(value) ? value.match(/\/p\/(\d+)/) : null);
  if (article) return `article_${article[1]}`;
  return "";
}

export const extractItemId = extractBvid;

export function routeVideoKey(
  bvid: string | null | undefined,
  page: number | string | null | undefined,
): string {
  return `${String(bvid || "")}:P${Math.max(1, Number(page) || 1)}`;
}

export const routeItemKey = routeVideoKey;

export function pickHintIds(hints: ZhihuPageHints = {}): Partial<ZhihuContext> {
  const out: Partial<ZhihuContext> = {};
  if (hints.mid) out.mid = hints.mid;
  if (hints.season_id) out.season_id = hints.season_id;
  if (hints.media_id) out.media_id = hints.media_id;
  if (hints.bvid) out.bvid = hints.bvid;
  if (hints.keyword) out.keyword = hints.keyword;
  return out;
}

export function resolveStableItemId(
  href: string,
  fallbacks: { transcriptId?: string; selectedId?: string } = {},
): string {
  const fromUrl = extractBvid(href);
  if (fromUrl) return fromUrl;
  if (fallbacks.transcriptId) return String(fallbacks.transcriptId);
  if (fallbacks.selectedId) return String(fallbacks.selectedId);
  return "";
}

export function itemIdFromRouteKey(key: string | null | undefined): string {
  const raw = String(key || "").trim();
  if (!raw) return "";
  return raw.replace(/:P\d+$/i, "");
}

/**
 * Zhihu question pages often lose `/answer/id` or expose another expanded card.
 * Resolve the active item without treating those DOM/URL wobbles as a new post.
 */
export function resolveSessionItemId(input: {
  href: string;
  generationLive?: boolean;
  sessionItemId?: string;
  captureItemId?: string;
  pinnedItemId?: string;
  transcriptId?: string;
  selectedId?: string;
  focusedCardId?: string;
}): string {
  const fromUrl = extractBvid(input.href);
  if (fromUrl) return fromUrl;
  if (input.generationLive && input.sessionItemId) {
    return extractBvid(input.sessionItemId) || String(input.sessionItemId);
  }
  if (input.captureItemId) {
    return extractBvid(input.captureItemId) || String(input.captureItemId);
  }
  if (input.pinnedItemId) {
    return extractBvid(input.pinnedItemId) || String(input.pinnedItemId);
  }
  if (input.transcriptId) return String(input.transcriptId);
  if (input.selectedId) return String(input.selectedId);
  if (input.focusedCardId) return String(input.focusedCardId);
  return "";
}

/**
 * Only an explicit URL that names a *different* answer/article/pin should
 * tear down an in-flight AI session. Dropping `/answer/id`, query/hash
 * churn, or expanding another card must not abort.
 */
export function shouldAbortAiForZhihuNavigation(input: {
  prevHref: string;
  nextHref: string;
  lastItemKey?: string;
}): boolean {
  const nextId = extractBvid(input.nextHref);
  if (!nextId) return false;
  const prevId = extractBvid(input.prevHref);
  const prevKey = prevId
    ? routeVideoKey(prevId, 1)
    : String(input.lastItemKey || "");
  return routeVideoKey(nextId, 1) !== prevKey;
}

export function extractUrlHints(href: string): ZhihuPageHints {
  const hints: ZhihuPageHints = {
    bvid: "",
    mid: "",
    season_id: "",
    media_id: "",
    keyword: "",
    fromVideoPath: false,
  };
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return hints;
  }
  hints.bvid = extractBvid(url.href) || "";
  hints.keyword = (
    url.searchParams.get("q") ||
    url.searchParams.get("query") ||
    url.searchParams.get("keyword") ||
    ""
  ).trim();
  const people = url.pathname.match(/\/people\/([^/]+)/);
  if (people?.[1]) hints.mid = decodeURIComponent(people[1]);
  const collection = url.pathname.match(/\/collection\/(\d+)/);
  if (collection?.[1]) hints.media_id = collection[1];
  const question = url.pathname.match(/\/question\/(\d+)/);
  if (question?.[1]) hints.season_id = question[1];
  if (/\/answer\/|zhuanlan\.zhihu\.com\/p\/|\/pin\//i.test(url.href)) {
    hints.fromVideoPath = true;
  }
  return hints;
}

export function detectContext(
  href: string,
  hints: ZhihuPageHints = {},
): ZhihuContext {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return { type: "unknown", source: "auto" };
  }
  const host = url.hostname.toLowerCase();
  const path = url.pathname;
  const merged: ZhihuPageHints = {
    ...extractUrlHints(href),
    ...Object.fromEntries(
      Object.entries(hints).filter(([, value]) => value != null && value !== ""),
    ),
  };

  if (host === "zhuanlan.zhihu.com" && /\/p\/\d+/.test(path)) {
    return {
      type: "video",
      source: "auto",
      bvid: extractBvid(url.href),
      page: 1,
      note: "zhuanlan",
    };
  }

  if (/\/question\/\d+\/answer\/\d+/.test(path)) {
    const ctx: ZhihuContext = {
      type: "video",
      source: "auto",
      bvid: extractBvid(url.href),
      page: 1,
      note: "answer",
    };
    if (merged.season_id) ctx.season_id = merged.season_id;
    return ctx;
  }

  if (/\/question\/\d+/.test(path)) {
    const ctx: ZhihuContext = {
      type: "selection",
      source: "auto",
      page: 1,
      note: "question",
    };
    const questionId = (path.match(/\/question\/(\d+)/) || [])[1];
    if (questionId) ctx.season_id = questionId;
    const itemId = extractBvid(url.href);
    if (itemId) ctx.bvid = itemId;
    return ctx;
  }

  if (/\/pin\/\d+/.test(path)) {
    return {
      type: "video",
      source: "auto",
      bvid: extractBvid(url.href),
      page: 1,
      note: "pin",
    };
  }

  const people = path.match(/^\/people\/([^/]+)/);
  if (people?.[1]) {
    return {
      type: "user",
      source: "auto",
      mid: decodeURIComponent(people[1]),
      note: "people",
    };
  }

  const collection = path.match(/\/collection\/(\d+)/);
  if (collection?.[1]) {
    return { type: "favorite", source: "auto", media_id: collection[1] };
  }

  if (/\/search/.test(path)) {
    const keyword = merged.keyword;
    if (keyword) return { type: "search", source: "auto", keyword, page: 1 };
    return { type: "unknown", source: "auto" };
  }

  if (merged.bvid) {
    return {
      type: "video",
      source: "auto",
      bvid: merged.bvid,
      page: 1,
      note: "dom_id",
      ...pickHintIds(merged),
    };
  }

  return { type: "unknown", source: "auto", ...pickHintIds(merged) };
}

export type BilibiliContext = ZhihuContext;
export type BilibiliPageHints = ZhihuPageHints;
export type BilibiliContextType = ZhihuContextType;
