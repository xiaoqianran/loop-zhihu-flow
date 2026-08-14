export type PostprocessRenderKind = "folio" | "mermaid" | "markdown";

export const HTML_FOLIO_PROMPT_ID = "builtin-html-reading-folio";
export const MERMAID_PROMPT_ID = "builtin-mermaid-learning-map";

export function looksLikeHtmlFolio(text: string | null | undefined): boolean {
  const raw = String(text || "");
  if (/```mermaid\s*\n/i.test(raw) && !/```html\s*\n/i.test(raw)) return false;
  const fence = raw.match(/```html\s*\n([\s\S]*?)```/i);
  const body = fence?.[1] || raw;
  return /<article\b[^>]*class=(["'])[^"']*\bbsb-folio\b/i.test(body);
}

/** Only a fenced html block, or an article.bsb-folio. Never a bare <article>. */
export function extractHtmlFolioSource(text: string | null | undefined): string {
  const raw = String(text || "");
  const fence = raw.match(/```html\s*\n([\s\S]*?)```/i);
  if (fence?.[1]) return String(fence[1]).trim();
  const article = raw.match(
    /<article\b[^>]*class=["'][^"']*\bbsb-folio\b[^>]*>[\s\S]*<\/article>/i,
  );
  return article ? article[0].trim() : "";
}

export function postprocessRenderKind(input: {
  promptId?: string | null;
  promptName?: string | null;
  text?: string | null;
  stage?: string | null;
  viewingPreprocess?: boolean;
}): PostprocessRenderKind {
  if (input.viewingPreprocess) return "markdown";
  if (input.stage && input.stage !== "postprocess") return "markdown";
  const id = String(input.promptId || "");
  const name = String(input.promptName || "");
  if (id === HTML_FOLIO_PROMPT_ID || /html-reading-folio/i.test(id)) return "folio";
  if (id === MERMAID_PROMPT_ID || /mermaid-learning-map/i.test(id)) return "mermaid";
  if (/html|阅读页|folio/i.test(name) && !/mermaid/i.test(name)) return "folio";
  if (/mermaid|图谱/i.test(name)) return "mermaid";
  return looksLikeHtmlFolio(input.text) ? "folio" : "markdown";
}

export function isHtmlFolioSourceForRun(
  input: Parameters<typeof postprocessRenderKind>[0],
): boolean {
  return postprocessRenderKind(input) === "folio";
}

export interface PostprocessSection {
  heading: string;
  mermaid: string;
  prose: string;
}

export function splitMermaidDocument(text: string | null | undefined): {
  title: string;
  sections: PostprocessSection[];
} {
  const raw = String(text || "").replace(/\r\n/g, "\n");
  const title = (raw.match(/^#\s+(.+)$/m) || [])[1]?.trim() || "";
  const sections: PostprocessSection[] = [];
  const fenceRe = /```mermaid\s*\n([\s\S]*?)```/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let index = 0;
  while ((match = fenceRe.exec(raw))) {
    const before = raw.slice(lastIndex, match.index);
    const headingMatch = before.match(/##\s+(.+)\s*$/m);
    const heading = headingMatch?.[1]?.trim() || `图 ${index + 1}`;
    const prose = before
      .replace(/##\s+.+\s*$/m, "")
      .replace(/^#\s+.+$/m, "")
      .trim();
    sections.push({ heading, mermaid: String(match[1] || "").trim(), prose });
    lastIndex = match.index + match[0].length;
    index += 1;
  }
  const tail = raw.slice(lastIndex).trim();
  if (!sections.length) {
    return {
      title,
      sections: [{ heading: title || "后处理", mermaid: "", prose: raw.trim() }],
    };
  }
  if (tail) {
    const last = sections[sections.length - 1];
    if (last) last.prose = [last.prose, tail].filter(Boolean).join("\n\n");
  }
  return { title, sections };
}

export function sanitizeReadingHtml(html: string | null | undefined): string {
  return String(html || "")
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[\s\S]*?<\/style>/gi, "")
    .replace(/<iframe\b[\s\S]*?<\/iframe>/gi, "")
    .replace(/on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "");
}

export type ScriptLoadDecision = "ready" | "failed" | "pending";

/** Never wait forever on a <script> whose load event already fired. */
export function decideScriptLoad(input: {
  globalAvailable?: boolean;
  markedReady?: boolean;
  markedFailed?: boolean;
}): ScriptLoadDecision {
  if (input.globalAvailable) return "ready";
  if (input.markedFailed) return "failed";
  if (input.markedReady) return "failed";
  return "pending";
}

export function paneShouldShow(activeId: string, paneId: string): boolean {
  return String(activeId || "") === String(paneId || "");
}

export function resolvePageGlobal<T = unknown>(
  name: string,
  scopes: Array<Record<string, unknown> | null | undefined>,
): T | null {
  for (const scope of scopes) {
    const value = scope?.[name];
    if (value != null) return value as T;
  }
  return null;
}

/** Mermaid 10 rejects ids that start with a digit or contain dots. */
export function mermaidDomId(prefix: string, index: number): string {
  const clean = String(prefix || "zhfMmd").replace(/[^a-zA-Z0-9]/g, "");
  const base = /^[A-Za-z]/.test(clean) ? clean : `mmd${clean}`;
  return `${base}${Math.max(0, Number(index) || 0)}${Date.now().toString(36)}`;
}
