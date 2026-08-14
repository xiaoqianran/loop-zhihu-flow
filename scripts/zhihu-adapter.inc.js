  // ═══════════════════════════════════════════════════════════════════════════
  // 知环 adapter — 整份保留 Bili SubBatch 6.8.1 产品体，只换采集与路由。
  // 内部仍用 item.bvid 当主键（值是 answer_ / article_ / pin_），字幕 cue 由段落充当。
  // 后声明覆盖同名 function（IIFE 内后写胜出）。
  // ═══════════════════════════════════════════════════════════════════════════

  const ZHF_BTN = "zhf-item-btn";
  const ZHF_CRAWL_KEY = "zhihuan.crawl";

  function zhfStorageKeys(key) {
    const k = String(key || "");
    if (!k) return [];
    const keys = [k];
    if (k.startsWith("zhihuan-")) keys.push(`bili-subbatch-${k.slice(8)}`);
    if (k.startsWith("bili-subbatch-")) keys.push(`zhihuan-${k.slice(14)}`);
    return [...new Set(keys)];
  }

  function storageGet(key, fallback) {
    for (const k of zhfStorageKeys(key)) {
      try {
        if (typeof GM_getValue === "function") {
          const gm = GM_getValue(k, null);
          if (gm != null && gm !== "") return gm;
        }
      } catch { /* try local */ }
      try {
        const local = localStorage.getItem(k);
        if (local != null && local !== "") return local;
      } catch { /* next key */ }
    }
    return fallback;
  }

  function storageSet(key, value) {
    const text = value == null ? "" : String(value);
    for (const k of zhfStorageKeys(key)) {
      try {
        if (typeof GM_setValue === "function") GM_setValue(k, text);
      } catch { /* keep local copy */ }
      try {
        localStorage.setItem(k, text);
      } catch { /* quota / private mode */ }
    }
  }

  function zhfStripPage(key) {
    return String(key || "").replace(/:P\d+$/i, "");
  }

  function zhfPinItemId(id) {
    const clean = extractBvid(id) || zhfStripPage(id);
    if (clean) state.zhfPinnedItemId = clean;
    return String(state.zhfPinnedItemId || "");
  }

  function zhfGenerationLive() {
    return !!(
      state.aiBusy
      || state.studioBusy
      || state.preprocessRun?.busy
      || (typeof anyAiRunBusy === "function" && anyAiRunBusy())
    );
  }

  function zhfSessionBoundId() {
    if (zhfGenerationLive()) {
      const fromInput = String(state.aiSessionInput?.vars?.bvid || "").split(",")[0].trim();
      if (fromInput) return extractBvid(fromInput) || fromInput;
      if (state.autoAnalyzeKey) return zhfStripPage(state.autoAnalyzeKey);
    }
    if (state.autoAnalyzePendingKey) return zhfStripPage(state.autoAnalyzePendingKey);
    return "";
  }

  function zhfFocusedCardId() {
    const expanded = document.querySelector(
      ".AnswerItem .RichContent:not(.is-collapsed), .AnswerItem.is-expanded, .ArticleItem .RichContent:not(.is-collapsed)",
    );
    const card = expanded?.closest?.(".AnswerItem, .ArticleItem, .PinItem, .ContentItem")
      || document.querySelector(".AnswerItem, .ArticleItem, .PinItem");
    if (!card) return "";
    const packed = zhfPackCard(card);
    return packed.bvid || "";
  }

  function zhfShouldAbortForHref(prevHref, nextHref, lastKey) {
    const nextId = extractBvid(nextHref);
    if (!nextId) return false;
    const prevId = extractBvid(prevHref);
    const prevKey = prevId ? routeVideoKey(prevId, 1) : String(lastKey || "");
    return routeVideoKey(nextId, 1) !== prevKey;
  }

  function zhfPostprocessKind(run, text) {
    if (state.aiViewingPreprocess) return "markdown";
    if (typeof currentAiWorkbenchStage === "function" && currentAiWorkbenchStage() !== "postprocess") {
      return "markdown";
    }
    const id = String(run?.promptId || "");
    const name = String(run?.promptName || "");
    if (id === DEFAULT_HTML_FOLIO_PROMPT_ID || /html-reading-folio/i.test(id)) return "folio";
    if (id === DEFAULT_PROMPT_ID || /mermaid-learning-map/i.test(id)) return "mermaid";
    if (/html|阅读页|folio/i.test(name) && !/mermaid/i.test(name)) return "folio";
    if (/mermaid|图谱/i.test(name)) return "mermaid";
    const raw = String(text || "");
    if (/```mermaid\s*\n/i.test(raw) && !/```html\s*\n/i.test(raw)) return "markdown";
    if (/<article\b[^>]*class=(["'])[^"']*\bbsb-folio\b/i.test(raw) || /```html\s*\n[\s\S]*bsb-folio/i.test(raw)) {
      return "folio";
    }
    return "markdown";
  }

  function zhfPaintToken() {
    return [
      typeof currentAiWorkbenchStage === "function" ? currentAiWorkbenchStage() : "",
      state.aiViewingPreprocess ? "pre" : "post",
      state.aiActiveRunId || "",
    ].join("|");
  }

  function resetAiCanvasRender() {
    // 后处理分栏自己管生命周期。切标签绝不能 bump 全局 renderEpoch，
    // 否则另一路 mermaid 队列会整表作废，然后卡在 ensureMermaid 上。
    if (state.aiPaintTimer) {
      clearTimeout(state.aiPaintTimer);
      state.aiPaintTimer = 0;
    }
    if (state.aiPaintRaf) {
      cancelAnimationFrame(state.aiPaintRaf);
      state.aiPaintRaf = 0;
    }
  }

  function extractBvid(text) {
    if (!text) return "";
    const value = String(text).trim();
    if (!value) return "";
    const ready = value.match(/^(answer|article|pin)_(\d+)$/i);
    if (ready) return `${ready[1].toLowerCase()}_${ready[2]}`;
    const ans = value.match(/\/answer\/(\d+)/i);
    if (ans) return `answer_${ans[1]}`;
    const pin = value.match(/\/pin\/(\d+)/i);
    if (pin) return `pin_${pin[1]}`;
    const art = value.match(/zhuanlan\.zhihu\.com\/p\/(\d+)/i) || value.match(/\/p\/(\d+)/);
    if (art && /zhuanlan|article|\/p\/\d+/i.test(value)) return `article_${art[1]}`;
    return "";
  }

  function zhfUrlFromId(id) {
    const m = String(id || "").match(/^(answer|article|pin)_(\d+)$/);
    if (!m) return "";
    if (m[1] === "article") return `https://zhuanlan.zhihu.com/p/${m[2]}`;
    if (m[1] === "pin") return `https://www.zhihu.com/pin/${m[2]}`;
    const q = location.href.match(/\/question\/(\d+)/);
    if (q) return `https://www.zhihu.com/question/${q[1]}/answer/${m[2]}`;
    return `https://www.zhihu.com/answer/${m[2]}`;
  }

  function zhfParseZop(el) {
    try { return JSON.parse(el?.getAttribute?.("data-zop") || "{}"); } catch { return {}; }
  }

  function zhfHtmlToText(html) {
    if (!html) return "";
    const box = document.createElement("div");
    box.innerHTML = String(html);
    box.querySelectorAll("script,style,noscript").forEach((n) => n.remove());
    const text = box.innerText || box.textContent || "";
    return text.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim();
  }

  function zhfHtmlToCues(html) {
    const text = zhfHtmlToText(html);
    if (!text) return [];
    const parts = text.split(/\n{2,}/).map((s) => s.trim()).filter((s) => s.length > 1);
    const source = parts.length ? parts : [text];
    const raw = source.map((content, i) => ({
      from: i,
      to: i + 1,
      content,
      location: i,
    }));
    return typeof toCues === "function" ? toCues(raw) : raw;
  }

  function zhfExpand(root) {
    (root || document).querySelectorAll(
      ".ContentItem-more, .Button.RichContent-collapsedText, button.ContentItem-expandButton",
    ).forEach((b) => { try { b.click(); } catch { /* ignore */ } });
  }

  function zhfCards(root) {
    const found = [...(root || document).querySelectorAll(
      ".AnswerItem, .ArticleItem, .PinItem, .List-item .ContentItem, .Post-content .ContentItem",
    )];
    const uniq = [];
    const seen = new Set();
    for (const el of found) {
      if (seen.has(el)) continue;
      seen.add(el);
      uniq.push(el);
    }
    return uniq;
  }

  function zhfItemType(item) {
    const zop = zhfParseZop(item);
    if (zop.type === "answer" || item.classList?.contains("AnswerItem")) return "answer";
    if (zop.type === "article" || /Post|Article/i.test(item.className || "")) return "article";
    if (zop.type === "pin" || /PinItem/i.test(item.className || "")) return "pin";
    if (location.hostname === "zhuanlan.zhihu.com") return "article";
    if (/\/pin\//.test(location.pathname)) return "pin";
    return "answer";
  }

  function zhfTitleOf(item) {
    const h1 = document.querySelector("h1.QuestionHeader-title, h1.Post-Title, .PinHeader-title");
    if (h1 && h1.textContent.trim() && !/\/people\//.test(location.pathname)) return h1.textContent.trim();
    const t = item.querySelector?.(".ContentItem-title a, h2.ContentItem-title a, .Post-Title, .PinItem-title");
    return (t && t.textContent.trim()) || zhfParseZop(item).title || document.title.replace(/ - 知乎$/, "");
  }

  function zhfUrlOf(item) {
    const meta = item.querySelector?.('meta[itemprop="url"]');
    const mu = meta?.getAttribute("content") || "";
    if (/\/answer\/|zhuanlan\.zhihu\.com\/p\/|\/pin\//i.test(mu)) return mu.split("?")[0];
    if (/\/answer\/|zhuanlan\.zhihu\.com\/p\/|\/pin\//i.test(location.href)) return location.href.split("?")[0];
    const zop = zhfParseZop(item);
    const q = location.href.match(/\/question\/(\d+)/);
    if (zop.itemId && q) return `https://www.zhihu.com/question/${q[1]}/answer/${zop.itemId}`;
    if (item.getAttribute?.("name") && q) return `https://www.zhihu.com/question/${q[1]}/answer/${item.getAttribute("name")}`;
    const a = item.querySelector?.(".ContentItem-title a, a[href*='/answer/'], a[href*='zhuanlan'], a[href*='/pin/']");
    return (a?.href || location.href).split("?")[0];
  }

  function zhfAuthorOf(item) {
    const zop = zhfParseZop(item);
    if (zop.authorName) return zop.authorName;
    const meta = item.querySelector?.('.AuthorInfo meta[itemprop="name"]');
    if (meta?.getAttribute("content")) return meta.getAttribute("content");
    const name = document.querySelector(".ProfileHeader-name");
    if (name && /\/people\//.test(location.pathname)) return name.textContent.trim();
    const link = item.querySelector?.(".AuthorInfo-name a, a.UserLink-link");
    return link ? link.textContent.trim() : "";
  }

  function zhfRichHtml(item) {
    const rich =
      item.querySelector?.(".RichText.ztext") ||
      item.querySelector?.(".RichText") ||
      item.querySelector?.(".RichContent-inner") ||
      item.querySelector?.(".Post-RichText") ||
      item.querySelector?.(".RichContent") ||
      item.querySelector?.(".PinItem-content-origin");
    return rich ? rich.innerHTML : "";
  }

  function zhfCardId(item) {
    const known = item?.dataset?.zhfId;
    if (known) return known;
    const zop = zhfParseZop(item);
    const type = zhfItemType(item);
    if (zop.itemId) {
      if (type === "article") return `article_${zop.itemId}`;
      if (type === "pin") return `pin_${zop.itemId}`;
      return `answer_${zop.itemId}`;
    }
    return extractBvid(zhfUrlOf(item));
  }

  function zhfPackCard(item, opts = {}) {
    const type = zhfItemType(item);
    const url = zhfUrlOf(item);
    const id = zhfCardId(item) || extractBvid(url) || `${type}_${Date.now()}`;
    if (item?.dataset) item.dataset.zhfId = id;
    const existing = (state.items || []).find((it) => it.bvid === id);
    if (opts.light || (existing?.data?.length && existing.subStatus === "ok")) {
      return existing || {
        bvid: id,
        aid: id,
        title: zhfTitleOf(item),
        author: zhfAuthorOf(item),
        page: 1,
        part: type,
        url,
        zhfType: type,
        data: [],
        cue_count: 0,
        subStatus: "empty",
        lan: "zh-CN",
        source: "dom",
      };
    }
    zhfExpand(item);
    const html = zhfRichHtml(item);
    const cues = zhfHtmlToCues(html);
    return {
      bvid: id,
      aid: id,
      title: zhfTitleOf(item),
      author: zhfAuthorOf(item),
      page: 1,
      part: type,
      url,
      zhfType: type,
      html,
      data: cues,
      cue_count: cues.length,
      subStatus: cues.length ? "ok" : "empty",
      lan: "zh-CN",
      source: "dom",
    };
  }

  function zhfPackStandalone() {
    const rich = document.querySelector(".Post-RichText, .Post-RichTextContainer .RichText, article .RichText, .PinItem-content-origin");
    if (!rich) return null;
    const fake = rich.closest(".Post-content, article, .ContentItem, .PinItem") || rich.parentElement;
    return zhfPackCard(fake);
  }

  function zhfExtractById(id) {
    const marked = document.querySelector(`[data-zhf-id="${id}"]`);
    if (marked) {
      const packed = zhfPackCard(marked);
      if (packed.cue_count) return packed;
    }
    zhfExpand(document);
    for (const card of zhfCards()) {
      const packed = zhfPackCard(card, { light: card.dataset.zhfId && card.dataset.zhfId !== id });
      if (packed.bvid === id && packed.cue_count) return packed;
    }
    const alone = zhfPackStandalone();
    if (alone && alone.bvid === id) return alone;
    const current = extractBvid(location.href);
    if (current === id) {
      const cards = zhfCards();
      if (cards[0]) return zhfPackCard(cards[0]);
      return alone;
    }
    return null;
  }

  function zhfPeopleId() {
    const m = location.pathname.match(/\/people\/([^/]+)/);
    return m ? decodeURIComponent(m[1]) : "";
  }

  function zhfQuestionId() {
    const m = location.pathname.match(/\/question\/(\d+)/);
    return m ? m[1] : "";
  }

  function extractPageHints(u) {
    const hints = {
      bvid: "",
      mid: "",
      season_id: "",
      media_id: "",
      keyword: "",
      fromVideoPath: false,
    };
    try {
      if (!u) u = new URL(location.href);
    } catch {
      return hints;
    }
    hints.bvid = extractBvid(u.href) || "";
    hints.keyword = (u.searchParams.get("q") || u.searchParams.get("query") || u.searchParams.get("keyword") || "").trim();
    const people = u.pathname.match(/\/people\/([^/]+)/);
    if (people) hints.mid = decodeURIComponent(people[1]);
    const col = u.pathname.match(/\/collection\/(\d+)/);
    if (col) hints.media_id = col[1];
    const qid = u.pathname.match(/\/question\/(\d+)/);
    if (qid) hints.season_id = qid[1];
    if (/\/answer\/|zhuanlan\.zhihu\.com\/p\/|\/pin\//i.test(u.href)) hints.fromVideoPath = true;
    return hints;
  }

  function pickHintIds(hints) {
    const o = {};
    if (hints.mid) o.mid = hints.mid;
    if (hints.season_id) o.season_id = hints.season_id;
    if (hints.media_id) o.media_id = hints.media_id;
    if (hints.bvid) o.bvid = hints.bvid;
    if (hints.keyword) o.keyword = hints.keyword;
    return o;
  }

  function detectContext(href) {
    let u;
    try { u = new URL(href || location.href); } catch { return { type: "unknown", source: "auto" }; }
    const host = u.hostname.toLowerCase();
    const path = u.pathname;
    const hints = extractPageHints(u);

    if (host === "zhuanlan.zhihu.com" && /\/p\/\d+/.test(path)) {
      return { type: "video", source: "auto", bvid: extractBvid(u.href), page: 1, note: "zhuanlan" };
    }
    if (/\/question\/\d+\/answer\/\d+/.test(path)) {
      return { type: "video", source: "auto", bvid: extractBvid(u.href), page: 1, season_id: zhfQuestionId() || hints.season_id, note: "answer" };
    }
    if (/\/question\/\d+/.test(path)) {
      return { type: "selection", source: "auto", season_id: (path.match(/\/question\/(\d+)/) || [])[1], bvid: extractBvid(u.href), page: 1, note: "question" };
    }
    if (/\/pin\/\d+/.test(path)) {
      return { type: "video", source: "auto", bvid: extractBvid(u.href), page: 1, note: "pin" };
    }
    const people = path.match(/^\/people\/([^/]+)/);
    if (people) {
      const mid = decodeURIComponent(people[1]);
      return { type: "user", source: "auto", mid, note: "people" };
    }
    if (/\/collection\/(\d+)/.test(path)) {
      return { type: "favorite", source: "auto", media_id: path.match(/\/collection\/(\d+)/)[1] };
    }
    if (/\/search/.test(path)) {
      const keyword = hints.keyword;
      if (keyword) return { type: "search", source: "auto", keyword, page: 1 };
      return { type: "unknown", source: "auto" };
    }
    if (hints.bvid) {
      return { type: "video", source: "auto", bvid: hints.bvid, page: 1, note: "dom_id" };
    }
    return { type: "unknown", source: "auto", ...pickHintIds(hints) };
  }

  function formatCtxBits(ctx) {
    const bits = [];
    if (ctx.bvid) bits.push(ctx.bvid);
    if (ctx.mid) bits.push(`user=${ctx.mid}`);
    if (ctx.season_id) bits.push(`question=${ctx.season_id}`);
    if (ctx.media_id) bits.push(`collection=${ctx.media_id}`);
    if (ctx.keyword) bits.push(`「${ctx.keyword}」`);
    if (ctx.note === "question") bits.push("问题页·可见回答");
    if (ctx.note === "people") bits.push("用户主页");
    if (ctx.note === "zhuanlan") bits.push("专栏");
    return bits.join(" · ") || location.href.slice(0, 80);
  }

  function routeVideoKey(bvid, page) {
    return `${String(bvid || "")}:P${Math.max(1, Number(page) || 1)}`;
  }

  function currentPageNumber() {
    return 1;
  }

  function zhfResolveItemId() {
    if (state.zhfDisplayKey) return zhfStripPage(state.zhfDisplayKey);
    const fromUrl = extractBvid(location.href);
    if (fromUrl) return fromUrl;
    const bound = zhfSessionBoundId();
    if (bound) return bound;
    if (state.zhfPinnedItemId) return String(state.zhfPinnedItemId);
    if (state.transcriptItem?.bvid) return String(state.transcriptItem.bvid);
    const selected = (state.items || []).find((it) => it.selected && it.bvid && it.subStatus === "ok");
    if (selected?.bvid) return String(selected.bvid);
    const any = (state.items || []).find((it) => it.bvid && it.subStatus === "ok");
    return any?.bvid ? String(any.bvid) : "";
  }

  function currentRouteVideoRef() {
    const ctx = detectContext(location.href);
    const bvid = zhfResolveItemId();
    if (!bvid) return null;
    return { bvid, page: 1, key: routeVideoKey(bvid, 1), ctx };
  }

  function currentRouteVideoKey() {
    if (state.autoCaptureKey && !state.autoCaptureAbortController?.signal?.aborted) {
      const urlId = extractBvid(location.href);
      if (!urlId || routeVideoKey(urlId, 1) === state.autoCaptureKey) {
        return state.autoCaptureKey;
      }
    }
    return currentRouteVideoRef()?.key || "";
  }

  function currentInputPreviewText(kind) {
    const input = state.aiSessionInput;
    if (kind === "processed") {
      const live = String(input?.vars?.processedSubtitle || state.preprocessRun?.text || "");
      if (live) return live;
      const sid = zhfStripPage(state.zhfDisplayKey) || zhfResolveItemId();
      const snap = sid && state.zhfSessions instanceof Map ? state.zhfSessions.get(routeVideoKey(sid, 1)) : null;
      return String(snap?.preprocessRun?.text || snap?.aiSessionInput?.vars?.processedSubtitle || "");
    }
    if (input?.vars?.rawSubtitle) return String(input.vars.rawSubtitle);
    const id = zhfStripPage(state.zhfDisplayKey) || zhfResolveItemId();
    const byId = id
      ? ((state.items || []).find((it) => it.bvid === id)
        || (state.transcriptItem?.bvid === id ? state.transcriptItem : null))
      : null;
    const current = byId
      || state.transcriptItem
      || (state.items || []).find((it) => it.subStatus === "ok" && it.data?.length)
      || null;
    if (current?.data?.length) {
      return typeof buildSubtitlePayload === "function"
        ? buildSubtitlePayload([current])
        : String(current.data.map((cue) => cue.content || "").join("\n"));
    }
    const ready = (typeof selectedItems === "function" ? selectedItems() : []).filter((it) => it.subStatus === "ok" && it.data?.length);
    return ready.length && typeof buildSubtitlePayload === "function" ? buildSubtitlePayload(ready) : "";
  }

  function zhfSessionRouteKey() {
    return currentRouteVideoKey()
      || (state.transcriptItem?.bvid ? routeVideoKey(state.transcriptItem.bvid, state.transcriptItem.page || 1) : "")
      || "zhihuan:active";
  }

  function knowledgeSourceKey(bvid, page) {
    return routeVideoKey(bvid, page);
  }

  function currentKnowledgeSource() {
    const routeKey = currentRouteVideoKey();
    const current = routeKey
      ? (state.items.find((it) => routeVideoKey(it.bvid, it.page || 1) === routeKey)
        || (routeVideoKey(state.transcriptItem?.bvid, state.transcriptItem?.page || 1) === routeKey ? state.transcriptItem : null))
      : (state.transcriptItem || selectedItems()[0] || null);
    const bvid = String(current?.bvid || state.aiSessionInput?.vars?.bvid || "").split(",")[0].trim();
    const page = Math.max(1, Number(current?.page || 1));
    return {
      sourceKey: knowledgeSourceKey(bvid, page),
      bvid,
      page,
      title: current?.title || state.aiSessionInput?.vars?.title || document.title || bvid,
      author: current?.author || state.aiSessionInput?.vars?.author || "",
    };
  }

  function persistStudioChat(routeKey = zhfSessionRouteKey()) {
    const key = String(routeKey || "").trim();
    if (!key) return;
    const store = loadStudioChatStore();
    store[key] = {
      messages: (state.studioMessages || []).slice(-40),
      memory: String(state.studioMemory || ""),
      memoryUntilId: String(state.studioMemoryUntilId || ""),
      memoryTurns: Number(state.studioMemoryTurns) || 0,
      contextPref: state.studioContextPref || "auto",
      updatedAt: Date.now(),
    };
    const keys = Object.keys(store).sort((a, b) => (store[b].updatedAt || 0) - (store[a].updatedAt || 0));
    for (const extra of keys.slice(24)) delete store[extra];
    try { storageSet(STUDIO_CHAT_STORE_KEY, JSON.stringify(store)); } catch { /* ignore */ }
  }

  function loadStudioChat(routeKey = zhfSessionRouteKey()) {
    const key = String(routeKey || "").trim();
    const store = loadStudioChatStore();
    const entry = (key && store[key]) || store["zhihuan:active"] || null;
    if (!entry) return;
    state.studioMessages = Array.isArray(entry.messages) ? entry.messages : [];
    state.studioMemory = String(entry.memory || "");
    state.studioMemoryUntilId = String(entry.memoryUntilId || "");
    state.studioMemoryTurns = Number(entry.memoryTurns) || 0;
    state.studioLastContextMeta = null;
    state.studioContextPref = ["raw", "processed"].includes(entry.contextPref) ? entry.contextPref : "auto";
  }

  function onMaybeNavigate() {
    const href = location.href;
    const hrefChanged = href !== lastHref;
    const explicitAbort = zhfShouldAbortForHref(lastHref, href, lastRouteVideoKey);
    if (!hrefChanged && !explicitAbort) return;
    lastHref = href;
    if (!explicitAbort) {
      // URL 丢掉 /answer/id、query/hash 抖动、或展开另一张卡片：不打断进行中的传入/生成。
      const keepId = extractBvid(href) || zhfResolveItemId();
      if (keepId) {
        lastRouteVideoKey = routeVideoKey(keepId, 1);
        zhfPinItemId(keepId);
      }
      refreshContextUI();
      return;
    }
    const nextId = extractBvid(href);
    const nextVideoKey = nextId ? routeVideoKey(nextId, 1) : "";
    persistStudioChat(lastRouteVideoKey || zhfSessionRouteKey());
    lastRouteVideoKey = nextVideoKey;
    zhfPinItemId(nextId);
    if (nextId) zhfRequestDisplay(nextId, { fromUrl: true });
    refreshContextUI();
  }

  function zhfSameItemKey(left, right) {
    return routeVideoKey(zhfStripPage(left) || left, 1) === routeVideoKey(zhfStripPage(right) || right, 1);
  }

  function scheduleAutoAnalyze(item, captureKey) {
    const id = item?.bvid || zhfStripPage(captureKey);
    if (!id) return;
    zhfDiscoverRecord({
      id,
      title: item?.title || "",
      author: item?.author || "",
      url: item?.url || "",
      kind: item?.part || item?.zhfType || "answer",
    }, { enqueue: !!state.autoAnalyzeEnabled });
  }

  function rememberTranscriptItem(item, opts = {}) {
    if (!item) return null;
    state.transcriptItem = item;
    state.transcriptItemKey = routeVideoKey(item.bvid, item.page || 1);
    if (opts.pin) zhfPinItemId(item.bvid);
    return item;
  }

  function zhfEscape(text) {
    return typeof escapeHtml === "function" ? escapeHtml(text) : String(text || "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function zhfSanitizeReadingHtml(html) {
    return String(html || "")
      .replace(/<script\b[\s\S]*?<\/script>/gi, "")
      .replace(/<style\b[\s\S]*?<\/style>/gi, "")
      .replace(/<iframe\b[\s\S]*?<\/iframe>/gi, "")
      .replace(/on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
      .replace(/javascript:/gi, "");
  }

  function zhfSplitMermaidDocument(text) {
    const raw = String(text || "").replace(/\r\n/g, "\n");
    const title = (raw.match(/^#\s+(.+)$/m) || [])[1]?.trim() || "";
    const sections = [];
    const fenceRe = /```mermaid\s*\n([\s\S]*?)```/gi;
    let lastIndex = 0;
    let match = fenceRe.exec(raw);
    let index = 0;
    while (match) {
      const before = raw.slice(lastIndex, match.index);
      const headingMatch = before.match(/##\s+(.+)\s*$/m);
      const heading = headingMatch?.[1]?.trim() || `图 ${index + 1}`;
      const prose = before.replace(/##\s+.+\s*$/m, "").replace(/^#\s+.+$/m, "").trim();
      sections.push({ heading, mermaid: String(match[1] || "").trim(), prose });
      lastIndex = match.index + match[0].length;
      index += 1;
      match = fenceRe.exec(raw);
    }
    const tail = raw.slice(lastIndex).trim();
    if (!sections.length) {
      return { title, sections: [{ heading: title || "后处理", mermaid: "", prose: raw.trim() }] };
    }
    if (tail) {
      const last = sections[sections.length - 1];
      last.prose = [last.prose, tail].filter(Boolean).join("\n\n");
    }
    return { title, sections };
  }

  function zhfEnsureShell() {
    const md = document.getElementById(PANEL_ID)?.querySelector('[data-role="ai-md"]');
    if (!md) return null;
    let panes = md.querySelector('[data-role="zhf-panes"]');
    if (!panes) {
      panes = document.createElement("div");
      panes.dataset.role = "zhf-panes";
      panes.className = "zhf-panes";
      md.appendChild(panes);
    }
    return {
      md,
      content: md.querySelector('[data-role="ai-content"]'),
      panes,
    };
  }

  function zhfSyncShell() {
    const shell = zhfEnsureShell();
    if (!shell) return null;
    const post = currentAiWorkbenchStage() === "postprocess" && !state.aiViewingPreprocess;
    if (shell.content) shell.content.hidden = !!post;
    shell.panes.hidden = !post;
    return shell;
  }

  function zhfGetPane(runId) {
    const shell = zhfEnsureShell();
    if (!shell || !runId) return null;
    const id = String(runId);
    const safeId = typeof CSS !== "undefined" && CSS.escape ? CSS.escape(id) : id.replace(/"/g, "");
    let pane = shell.panes.querySelector(`[data-zhf-pane="${safeId}"]`);
    if (!pane) {
      pane = document.createElement("article");
      pane.className = "zhf-pane";
      pane.dataset.zhfPane = id;
      shell.panes.appendChild(pane);
    }
    return pane;
  }

  function zhfShowPane(runId) {
    const shell = zhfSyncShell();
    if (!shell) return;
    const id = String(runId || "");
    const empty = shell.panes.querySelector("[data-zhf-empty]");
    if (empty) empty.hidden = true;
    let active = null;
    shell.panes.querySelectorAll("[data-zhf-pane]").forEach((pane) => {
      const on = pane.dataset.zhfPane === id;
      pane.classList.toggle("is-active", on);
      pane.hidden = !on;
      if (on) active = pane;
    });
    if (active?._zhfMermaidBlocks?.length) {
      zhfScheduleMermaid(active, active._zhfMermaidBlocks, shell.md);
    }
  }

  function zhfShowTaskEmpty(task) {
    const shell = zhfSyncShell();
    if (!shell) return;
    shell.panes.querySelectorAll("[data-zhf-pane]").forEach((pane) => {
      pane.classList.remove("is-active");
      pane.hidden = true;
    });
    let empty = shell.panes.querySelector("[data-zhf-empty]");
    if (!empty) {
      empty = document.createElement("div");
      empty.dataset.zhfEmpty = "1";
      empty.className = "zhf-pane is-active";
      shell.panes.appendChild(empty);
    }
    empty.hidden = false;
    empty.classList.add("is-active");
    empty.innerHTML = `<div class="bsb-empty"><div class="bsb-empty-ico">◇</div><strong>${zhfEscape(task ? taskDisplayName(task) : "后处理")}</strong><span>这个产物还没有运行结果。点击“运行”生成。</span></div>`;
  }

  function zhfPaneHash(run) {
    const raw = String(run?.raw || "");
    return `${run?.status || ""}:${run?.busy ? "1" : "0"}:${raw.length}:${raw.slice(-96)}`;
  }

  function zhfWriteStream(pane, text, busy) {
    let pre = pane.querySelector(":scope > .zhf-stream");
    if (!pre) {
      pane.replaceChildren();
      pre = document.createElement("pre");
      pre.className = "zhf-stream";
      pane.appendChild(pre);
    }
    pre.textContent = String(text || "正在等待模型返回…");
    let caret = pane.querySelector(":scope > .zhf-caret");
    if (busy && !caret) {
      caret = document.createElement("span");
      caret.className = "zhf-caret bsb-ai-caret";
      caret.setAttribute("aria-hidden", "true");
      pane.appendChild(caret);
    } else if (!busy && caret) caret.remove();
    pane.dataset.hydrated = "0";
  }

  function zhfMountFolio(pane, run, source) {
    const box = document.getElementById(PANEL_ID)?.querySelector('[data-role="ai-md"]');
    pane.replaceChildren();
    if (typeof mountHtmlFolio === "function") {
      try {
        mountHtmlFolio(pane, source, box);
      } catch (error) {
        const wrap = document.createElement("article");
        wrap.className = "bsb-folio";
        wrap.innerHTML = `<p>${zhfEscape(String(error?.message || error))}</p>`;
        pane.appendChild(wrap);
      }
    } else {
      const wrap = document.createElement("article");
      wrap.className = "bsb-folio";
      wrap.innerHTML = zhfSanitizeReadingHtml(source) || `<p>${zhfEscape(source || "空阅读页")}</p>`;
      pane.appendChild(wrap);
    }
    pane.dataset.kind = "folio";
    pane.dataset.hydrated = "1";
    pane.dataset.renderedHash = zhfPaneHash(run);
  }

  function zhfScheduleMermaid(host, blocks, scrollRoot) {
    const nodes = Array.from(host?.querySelectorAll?.(".mermaid[data-bsb-m]") || []);
    if (!nodes.length || typeof renderMermaidNode !== "function") return;
    if (host._zhfMermaidIo) {
      try { host._zhfMermaidIo.disconnect(); } catch { /* ignore */ }
    }
    const epoch = state.renderEpoch;
    const renderOne = (node) => {
      if (node.dataset.bsbState === "done" && node.querySelector("svg, .bsb-mermaid-card")) return;
      const idx = Number(node.dataset.bsbM);
      void renderMermaidNode(node, blocks[idx] || "", idx, epoch);
    };
    const paneOn = !host.hidden && (host.classList.contains("is-active") || !host.classList.contains("zhf-pane"));
    if (paneOn) {
      nodes.forEach(renderOne);
      return;
    }
    if (typeof IntersectionObserver === "function") {
      host._zhfMermaidIo = new IntersectionObserver((entries, observer) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          observer.unobserve(entry.target);
          renderOne(entry.target);
        }
      }, { root: scrollRoot || null, rootMargin: "320px 0px", threshold: 0.01 });
      nodes.forEach((node) => {
        if (node.dataset.bsbState === "done" && node.querySelector("svg, .bsb-mermaid-card")) return;
        node.dataset.bsbState = "pending";
        host._zhfMermaidIo.observe(node);
      });
    } else {
      nodes.forEach(renderOne);
    }
  }

  async function zhfMountBilibiliMarkdown(pane, run, source) {
    const seq = pane.dataset.paintSeq;
    const box = document.getElementById(PANEL_ID)?.querySelector('[data-role="ai-md"]');
    const originalSource = String(source || "");
    const text = typeof sanitizeMermaidTimestampCitationsInMarkdown === "function"
      ? sanitizeMermaidTimestampCitationsInMarkdown(originalSource)
      : originalSource;
    try { await ensureMarkdownCore(); } catch { /* marked / DOMPurify optional */ }
    if (typeof hasMathSyntax === "function" && hasMathSyntax(text)) {
      try { await ensureKatex(); } catch { /* math optional */ }
    }
    if (seq && pane.dataset.paintSeq !== seq) return;
    const prepared = typeof prepareMarkdownMath === "function"
      ? prepareMarkdownMath(text)
      : { md: text, maths: [] };
    const mermaidBlocks = [];
    const esc = typeof escapeHtml === "function" ? escapeHtml : zhfEscape;
    const md2 = String(prepared.md || "").replace(/```mermaid\s*\n([\s\S]*?)```/gi, (_, code) => {
      const i = mermaidBlocks.length;
      mermaidBlocks.push(String(code || "").trim());
      return `\n\n<div class="mermaid" data-bsb-m="${i}">${esc(String(code || "").trim())}</div>\n\n`;
    });
    let html;
    try {
      html = typeof marked !== "undefined" && marked.parse ? marked.parse(md2) : simpleMarkdownFallback(md2);
    } catch {
      html = typeof simpleMarkdownFallback === "function" ? simpleMarkdownFallback(md2) : `<pre>${esc(md2)}</pre>`;
    }
    if (prepared.maths?.length && typeof replaceMathPlaceholders === "function") {
      html = replaceMathPlaceholders(html, prepared.maths, katexToHtml);
    }
    if (typeof sanitizeRenderedHtml === "function") html = sanitizeRenderedHtml(html);
    pane.innerHTML = html || `<p>${esc(text || "空产物")}</p>`;
    pane.querySelectorAll("a[href]").forEach((a) => {
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    });
    try { if (typeof linkifyTimestamps === "function") linkifyTimestamps(pane); } catch { /* ignore */ }
    try { if (typeof buildToc === "function") buildToc(pane); } catch { /* ignore */ }
    pane._zhfMermaidBlocks = mermaidBlocks;
    if (mermaidBlocks.length) zhfScheduleMermaid(pane, mermaidBlocks, box);
    if (typeof hasCodeSyntax === "function" && hasCodeSyntax(text) && typeof enhanceCodeBlocks === "function") {
      try { await enhanceCodeBlocks(pane, state.renderEpoch); } catch { /* ignore */ }
    }
    if (seq && pane.dataset.paintSeq !== seq) return;
    pane.dataset.kind = mermaidBlocks.length ? "mermaid" : "markdown";
    pane.dataset.hydrated = "1";
    pane.dataset.renderedHash = zhfPaneHash(run);
    pane.dataset.zhfRun = String(run?.id || "");
  }

  function zhfMountMermaidFallback(pane, run, source) {
    pane.dataset.paintSeq = String((Number(pane.dataset.paintSeq || 0) || 0) + 1);
    void zhfMountBilibiliMarkdown(pane, run, source);
  }

  function zhfMountPlain(pane, run, source) {
    pane.dataset.paintSeq = String((Number(pane.dataset.paintSeq || 0) || 0) + 1);
    void zhfMountBilibiliMarkdown(pane, run, source);
  }

  function zhfLibGlobal(name) {
    const scopes = [];
    try { scopes.push(pageWindow); } catch { /* ignore */ }
    try { scopes.push(typeof unsafeWindow !== "undefined" ? unsafeWindow : null); } catch { /* ignore */ }
    try { scopes.push(window); } catch { /* ignore */ }
    try { scopes.push(globalThis); } catch { /* ignore */ }
    for (const scope of scopes) {
      try {
        if (scope && scope[name]) return scope[name];
      } catch { /* ignore */ }
    }
    return null;
  }

  function zhfGmFetchText(url) {
    return new Promise((resolve, reject) => {
      if (typeof GM_xmlhttpRequest !== "function") {
        reject(new Error("no GM_xmlhttpRequest"));
        return;
      }
      GM_xmlhttpRequest({
        method: "GET",
        url,
        timeout: 25000,
        onload: (res) => {
          if (res.status && res.status >= 400) reject(new Error(`HTTP ${res.status}`));
          else resolve(String(res.responseText || ""));
        },
        onerror: () => reject(new Error("xhr " + url)),
        ontimeout: () => reject(new Error("timeout " + url)),
      });
    });
  }

  function zhfEvalLibrary(code) {
    const runner = new Function(code);
    runner.call(typeof globalThis !== "undefined" ? globalThis : window);
  }

  function zhfInitMermaid() {
    const api = zhfLibGlobal("mermaid");
    if (!api || typeof api.initialize !== "function") return null;
    if (api.__zhfReady) return api;
    const config = {
      startOnLoad: false,
      theme: "base",
      securityLevel: "strict",
      fontFamily: 'Inter, "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
      suppressErrorRendering: true,
      deterministicIds: false,
      flowchart: {
        htmlLabels: false,
        useMaxWidth: false,
        curve: "basis",
        nodeSpacing: 48,
        rankSpacing: 64,
        padding: 16,
      },
    };
    try {
      if (typeof mermaidThemeVariablesForFlavor === "function") {
        config.themeVariables = mermaidThemeVariablesForFlavor();
      }
      if (typeof mermaidThemeCssForFlavor === "function") {
        config.themeCSS = mermaidThemeCssForFlavor();
      }
    } catch { /* theme helpers optional */ }
    api.initialize(config);
    api.__zhfReady = true;
    return api;
  }

  async function ensureMermaid() {
    if (zhfInitMermaid()) {
      state.renderLibs.mermaid = true;
      return;
    }
    if (state.zhfMermaidLoading) {
      await state.zhfMermaidLoading;
      if (!zhfInitMermaid()) throw new Error("mermaid unavailable");
      return;
    }
    const urls = [
      "https://cdn.jsdelivr.net/npm/mermaid@10.9.1/dist/mermaid.min.js",
      "https://unpkg.com/mermaid@10.9.1/dist/mermaid.min.js",
      "https://cdnjs.cloudflare.com/ajax/libs/mermaid/10.9.1/mermaid.min.js",
    ];
    state.zhfMermaidLoading = (async () => {
      let lastError = null;
      for (const url of urls) {
        try {
          const code = await zhfGmFetchText(url);
          if (!/mermaid/i.test(code) || code.length < 1000) {
            throw new Error("bad mermaid payload");
          }
          zhfEvalLibrary(code);
          if (!zhfInitMermaid()) throw new Error("mermaid global missing after eval");
          state.renderLibs.mermaid = true;
          return;
        } catch (error) {
          lastError = error;
        }
      }
      state.renderLibs.mermaid = false;
      throw lastError || new Error("mermaid load failed");
    })();
    try {
      await state.zhfMermaidLoading;
    } finally {
      state.zhfMermaidLoading = null;
    }
  }

  async function zhfEnsureMermaidSoft() {
    try {
      await ensureMermaid();
      return !!zhfLibGlobal("mermaid");
    } catch (error) {
      console.warn("[zhihuan] mermaid load", error);
      return false;
    }
  }

  function zhfMermaidCode(raw) {
    let code = String(raw || "").trim();
    code = code.replace(/^\s*mermaid\s*\r?\n/i, "");
    if (typeof stripMermaidTimestampCitations === "function") {
      code = stripMermaidTimestampCitations(code);
    }
    return code;
  }

  function zhfMountMermaidSvg(slot, svg, idx) {
    const tpl = document.createElement("template");
    tpl.innerHTML = String(svg || "").trim();
    const svgNode = tpl.content.querySelector("svg");
    if (!svgNode) throw new Error("Mermaid 未返回有效 SVG");
    if (typeof buildMermaidCard === "function") {
      slot.replaceChildren(buildMermaidCard(svgNode, idx, slot));
      return;
    }
    const box = document.createElement("div");
    box.className = "zhf-mmd-svg";
    box.appendChild(svgNode);
    slot.replaceChildren(box);
  }

  function zhfMarkSlotError(slot, message) {
    let note = slot.querySelector(".zhf-mmd-err");
    if (!note) {
      note = document.createElement("p");
      note.className = "zhf-mmd-err";
      slot.appendChild(note);
    }
    note.textContent = message;
  }

  async function zhfHydrateMermaidPane(pane, run) {
    if (!pane || pane.dataset.kind !== "mermaid") return;
    if (pane._zhfMermaidBlocks?.length) {
      zhfScheduleMermaid(pane, pane._zhfMermaidBlocks, document.getElementById(PANEL_ID)?.querySelector('[data-role="ai-md"]'));
      pane.dataset.hydrated = "1";
      return;
    }
    const slots = [...pane.querySelectorAll(".zhf-mmd")];
    if (!slots.length) {
      pane.dataset.hydrated = "1";
      return;
    }
    pane.dataset.zhfRun = String(run?.id || "");
    pane.querySelectorAll("[data-zhf-mmd-retry]").forEach((button) => {
      button.disabled = true;
      button.textContent = "渲染中…";
    });
    const ok = await zhfEnsureMermaidSoft();
    const api = zhfInitMermaid();
    if (!ok || !api || !pane.isConnected) {
      slots.forEach((slot) => zhfMarkSlotError(slot, "图库未加载。点「渲染图」重试（走油猴通道，不吃知乎 CSP）。"));
      pane.dataset.hydrated = "0";
      return;
    }
    let drew = 0;
    for (const slot of slots) {
      const src = zhfMermaidCode(slot.querySelector(".zhf-mmd-src")?.textContent || "");
      if (!src) continue;
      const idx = Number(slot.dataset.zhfMmd) || 0;
      try {
        const id = `zhfMmd${idx}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
        const rendered = await api.render(id, src);
        if (!rendered?.svg || !pane.isConnected) continue;
        zhfMountMermaidSvg(slot, rendered.svg, idx);
        drew += 1;
      } catch (error) {
        zhfMarkSlotError(slot, `渲染失败：${String(error?.message || error).slice(0, 160)}`);
      }
    }
    pane.dataset.hydrated = drew ? "1" : "0";
    pane.querySelectorAll("[data-zhf-mmd-retry]").forEach((button) => {
      button.disabled = false;
      button.textContent = drew ? "已渲染" : "渲染图";
    });
  }

  function zhfPaneLooksPainted(pane) {
    return !!pane?.querySelector?.(".bsb-folio-shell, .bsb-mermaid-card, .bsb-toc, article.bsb-folio, .mermaid[data-bsb-m]");
  }

  async function zhfCommitPaneAsync(run, source) {
    const pane = zhfGetPane(run.id);
    if (!pane) return;
    if (state.aiActiveRunId === run.id) zhfShowPane(run.id);
    const text = source == null ? String(run.raw || "") : String(source || "");
    const hash = zhfPaneHash({ ...run, raw: text });
    if (pane.dataset.renderedHash === hash && pane.dataset.hydrated === "1" && zhfPaneLooksPainted(pane)) {
      if (pane._zhfMermaidBlocks?.length && !pane.querySelector(".bsb-mermaid-card, svg")) {
        zhfScheduleMermaid(pane, pane._zhfMermaidBlocks, document.getElementById(PANEL_ID)?.querySelector('[data-role="ai-md"]'));
      }
      return;
    }
    const seq = String((Number(pane.dataset.paintSeq || 0) || 0) + 1);
    pane.dataset.paintSeq = seq;
    const kind = zhfPostprocessKind(run, text);
    try {
      if (kind === "folio") {
        try { await ensureMarkdownCore(); } catch { /* DOMPurify optional */ }
        if (pane.dataset.paintSeq !== seq) return;
        zhfMountFolio(pane, run, text);
        return;
      }
      await zhfMountBilibiliMarkdown(pane, run, text);
    } catch (error) {
      if (pane.dataset.paintSeq !== seq) return;
      pane.replaceChildren();
      const pre = document.createElement("pre");
      pre.className = "zhf-stream";
      pre.textContent = text || String(error?.message || error || "");
      pane.appendChild(pre);
      pane.dataset.kind = kind === "mermaid" ? "mermaid" : "markdown";
      pane.dataset.hydrated = "1";
      pane.dataset.renderedHash = hash;
      console.warn("[zhihuan] postprocess paint", error);
    }
  }

  function zhfCommitPane(run, source) {
    void zhfCommitPaneAsync(run, source);
  }

  function zhfPaintRun(run) {
    const pane = zhfGetPane(run.id);
    if (!pane) return;
    zhfShowPane(run.id);
    if (run.busy) {
      zhfWriteStream(pane, run.raw || run.statusText || "正在生成…", true);
      return;
    }
    if (!run.raw) {
      pane.replaceChildren();
      const empty = document.createElement("div");
      empty.className = "bsb-empty";
      empty.innerHTML = `<div class="bsb-empty-ico">${run.status === "error" ? "!" : "◇"}</div><strong>${zhfEscape(run.config?.name || run.config?.model || "产物")}</strong><span>${zhfEscape(run.error || run.statusText || "这个产物还没有运行结果。")}</span>`;
      pane.appendChild(empty);
      pane.dataset.hydrated = "1";
      pane.dataset.renderedHash = zhfPaneHash(run);
      return;
    }
    const hollowMermaid = pane.querySelector(".mermaid[data-bsb-m]")
      && !pane.querySelector("svg, .bsb-mermaid-card, .bsb-folio-shell");
    if (hollowMermaid) {
      pane.dataset.hydrated = "0";
      pane.dataset.renderedHash = "";
    }
    zhfCommitPane(run, run.raw);
  }

  function zhfSelectRun(runId) {
    if (state.ui) state.ui.aiStage = "postprocess";
    state.aiViewingPreprocess = false;
    applyAiWorkbenchStageUi();
    const run = state.aiRuns.get(String(runId || ""));
    if (!run) return;
    const root = ensurePanel();
    const box = root.querySelector('[data-role="ai-md"]');
    const previous = getActiveAiRun();
    if (previous && previous !== run && box) {
      previous.scrollTop = box.scrollTop;
      previous.stickBottom = state.aiStickBottom;
      previous.userReading = state.aiUserReading;
    }
    if (run.taskId) state.aiActiveTaskId = run.taskId;
    state.aiActiveRunId = run.id;
    syncActiveRunBridge(run);
    state.aiStickBottom = run.busy ? run.stickBottom !== false : false;
    state.aiUserReading = run.busy ? !!run.userReading : true;
    zhfSyncShell();
    zhfShowPane(run.id);
    zhfPaintRun(run);
    if (box && !run.busy) box.scrollTop = Math.max(0, Number(run.scrollTop) || 0);
    renderAiResultTabs();
    refreshAiChips();
    setAiBusy(anyAiRunBusy());
    const meta = root.querySelector('[data-role="ai-canvas-meta"]');
    if (meta) meta.textContent = `${run.promptName || "产物"} · ${run.config?.name || run.config?.model || ""}`;
    setStatus(`${run.promptName || "产物"} · ${run.config?.name || run.config?.model || ""} · ${run.statusText || run.status}`, run.status === "error" ? "err" : run.status === "done" ? "ok" : undefined);
  }

  async function setAiWorkbenchStage(stage, opts = {}) {
    const prev = currentAiWorkbenchStage();
    const next = stage === "postprocess" ? "postprocess" : stage === "chat" ? "chat" : "preprocess";
    if (prev === "chat" && next !== "chat") persistStudioChat();
    if (state.ui) state.ui.aiStage = next;
    applyAiWorkbenchStageUi();
    if (!opts.silent) saveUiGeom();
    if (opts.render === false) return;
    zhfHydrateDisplayedSession();
    zhfSyncShell();
    if (next === "preprocess") {
      await renderPreprocessCanvas();
      return;
    }
    if (next === "chat") {
      loadStudioChat();
      renderStudioCanvas();
      return;
    }
    zhfRevealDisplayedResults({ fromSwitch: true });
  }

  function isHtmlFolioSource(text) {
    const run = typeof getActiveAiRun === "function" ? getActiveAiRun() : null;
    return zhfPostprocessKind(run, text) === "folio";
  }

  function extractHtmlFolioSource(text) {
    const raw = String(text || "");
    const run = typeof getActiveAiRun === "function" ? getActiveAiRun() : null;
    const kind = zhfPostprocessKind(run, raw);
    if (kind === "mermaid") return "";
    const fence = raw.match(/```html\s*\n([\s\S]*?)```/i);
    if (fence?.[1] && (kind === "folio" || /bsb-folio/i.test(fence[1]))) return String(fence[1]).trim();
    const article = raw.match(/<article\b[^>]*class=["'][^"']*\bbsb-folio\b[^>]*>[\s\S]*<\/article>/i);
    return article ? article[0].trim() : "";
  }

  function zhfStreamBelongsHere(ownerKey) {
    if (!ownerKey) return currentAiWorkbenchStage() === "postprocess";
    return ownerKey === state.zhfDisplayKey;
  }

  function paintAiStreamText(full, ownerKey) {
    if (currentAiWorkbenchStage() !== "postprocess") return;
    if (ownerKey && !zhfStreamBelongsHere(ownerKey)) return;
    const run = typeof getActiveAiRun === "function" ? getActiveAiRun() : null;
    if (!run) return;
    if (run.zhfOwnerKey && run.zhfOwnerKey !== state.zhfDisplayKey) return;
    const pane = zhfGetPane(run.id);
    if (pane) zhfWriteStream(pane, full, !!run.busy);
  }

  async function requestPreprocessChunk(runtime, cfg, prompt, vars, statusPrefix) {
    const messages = buildAiMessagesForProfile(cfg, vars, prompt);
    if (!messages.length) throw new Error("预处理 Prompt 为空");
    let latest = "";
    const mine = !runtime?.zhfSilent && (!runtime?.zhfOwnerKey || runtime.zhfOwnerKey === state.zhfDisplayKey);
    return await new Promise((resolve, reject) => {
      requestChatCompletion({
        runtime,
        baseUrl: cfg.baseUrl,
        apiKey: cfg.apiKey,
        model: cfg.model,
        temperature: cfg.temperature,
        maxTokens: cfg.maxTokens,
        messages,
        stream: cfg.stream !== false,
        onStatus(msg) {
          if (runtime.abort || state.aiAbort) return;
          if (!mine) return;
          if (state.preprocessRun) state.preprocessRun.statusText = `${statusPrefix} · ${msg}`;
          renderAiResultTabs();
          setStatus(`预处理 · ${statusPrefix} · ${msg}`);
        },
        onDelta(_delta, full) {
          latest = String(full || "");
        },
        onDone(full) { resolve(String(full || latest || "").trim()); },
        onError(err) { reject(err instanceof Error ? err : new Error(String(err || "预处理失败"))); },
      });
    });
  }

  function renderPostprocessCanvas() {
    const root = ensurePanel();
    if (state.ui) state.ui.aiStage = "postprocess";
    state.aiViewingPreprocess = false;
    applyAiWorkbenchStageUi();
    renderAiResultTabs();
    zhfSyncShell();
    const meta = root.querySelector('[data-role="ai-canvas-meta"]');
    const tasks = currentPostTasks().filter((t) => t.enabled !== false);
    const task = tasks.find((t) => t.id === state.aiActiveTaskId) || tasks[0];
    const runs = task
      ? state.aiRunOrder.map((id) => state.aiRuns.get(id)).filter((r) => r?.taskId === task.id)
      : [];
    const preferred = runs.find((r) => r.id === state.aiActiveRunId) || runs[0];
    if (preferred) {
      zhfSelectRun(preferred.id);
      return;
    }
    if (task) {
      selectAiOutputTask(task.id);
      return;
    }
    const shell = zhfEnsureShell();
    if (meta) meta.textContent = "暂无后处理产物";
    if (shell) {
      shell.panes.innerHTML = '<div class="bsb-empty"><div class="bsb-empty-ico">◇</div><strong>还没有后处理产物</strong><span>打开“处理方案”添加全 Mermaid 学习图谱或 HTML 阅读页。</span></div>';
    }
    saveUiGeom();
  }

  function selectAiOutputTask(taskId) {
    if (state.ui) state.ui.aiStage = "postprocess";
    state.aiViewingPreprocess = false;
    applyAiWorkbenchStageUi();
    const task = currentPostTasks().find((t) => t.id === String(taskId || ""));
    if (!task) return Promise.resolve();
    state.aiActiveTaskId = task.id;
    const runs = state.aiRunOrder.map((id) => state.aiRuns.get(id)).filter((r) => r?.taskId === task.id);
    renderAiResultTabs();
    zhfSyncShell();
    if (runs.length) {
      const preferred = runs.find((r) => r.id === state.aiActiveRunId) || runs[0];
      zhfSelectRun(preferred.id);
      return Promise.resolve();
    }
    zhfShowTaskEmpty(task);
    return Promise.resolve();
  }

  function selectAiRun(runId) {
    zhfSelectRun(runId);
    return Promise.resolve();
  }

  function loadScriptOnce(src, globalCheck) {
    const ready = () => {
      if (globalCheck && globalCheck()) return true;
      const hint = String(src || "");
      if (/mermaid/i.test(hint)) return !!zhfLibGlobal("mermaid");
      if (/marked/i.test(hint)) return !!zhfLibGlobal("marked");
      if (/purify|dompurify/i.test(hint)) return !!zhfLibGlobal("DOMPurify");
      if (/katex/i.test(hint)) return !!zhfLibGlobal("katex");
      if (/highlight/i.test(hint)) return !!zhfLibGlobal("hljs");
      return false;
    };
    return (async () => {
      if (ready()) return;
      try {
        const code = await zhfGmFetchText(src);
        zhfEvalLibrary(code);
        if (ready()) return;
      } catch { /* page tag fallback below */ }
      await new Promise((resolve, reject) => {
        if (ready()) return resolve();
        const existed = document.querySelector(`script[data-bsb-src="${src}"]`);
        if (existed) {
          if (existed.dataset.bsbState === "ok" && ready()) return resolve();
          if (existed.dataset.bsbState === "err") return reject(new Error("load " + src));
          const timer = window.setTimeout(() => reject(new Error("timeout " + src)), 8000);
          existed.addEventListener("load", () => { clearTimeout(timer); if (ready()) resolve(); else reject(new Error("load " + src)); }, { once: true });
          existed.addEventListener("error", () => { clearTimeout(timer); reject(new Error("load " + src)); }, { once: true });
          return;
        }
        const script = document.createElement("script");
        script.src = src;
        script.async = true;
        script.dataset.bsbSrc = src;
        const timer = window.setTimeout(() => {
          script.dataset.bsbState = "err";
          reject(new Error("timeout " + src));
        }, 8000);
        script.onload = () => {
          clearTimeout(timer);
          script.dataset.bsbState = "ok";
          if (ready()) resolve();
          else reject(new Error("load " + src));
        };
        script.onerror = () => {
          clearTimeout(timer);
          script.dataset.bsbState = "err";
          reject(new Error("failed to load " + src));
        };
        (document.head || document.documentElement).appendChild(script);
      });
    })();
  }

  async function selectPreprocessResult() {
    const run = state.preprocessRun;
    if (!run) return;
    if (state.ui) state.ui.aiStage = "preprocess";
    state.aiInputView = "processed";
    applyAiWorkbenchStageUi();
    state.aiViewingPreprocess = true;
    zhfSyncShell();
    renderAiResultTabs();
    await renderPreprocessCanvas();
    setStatus(
      `预处理 · ${run.promptName || "字幕规范化"} · ${run.statusText || run.status}`,
      run.status === "error" ? "err" : run.status === "done" ? "ok" : undefined,
    );
  }

  async function renderAiMarkdown(md, { streaming } = {}) {
    if (state.aiViewingPreprocess || currentAiWorkbenchStage() === "preprocess") {
      if (streaming) {
        paintAiStreamText(md);
        return;
      }
      await renderPreprocessCanvas();
      return;
    }
    if (currentAiWorkbenchStage() === "postprocess" && !state.aiViewingPreprocess) {
      const run = typeof getActiveAiRun === "function" ? getActiveAiRun() : null;
      if (run) {
        if (run.zhfOwnerKey && run.zhfOwnerKey !== state.zhfDisplayKey) return;
        if (streaming) {
          const pane = zhfGetPane(run.id);
          if (pane) zhfWriteStream(pane, md, true);
        } else zhfCommitPane(run, md);
        return;
      }
    }
    if (streaming) {
      paintAiStreamText(md);
      return;
    }
    const host = document.getElementById(PANEL_ID)?.querySelector('[data-role="ai-content"]');
    if (!host) return;
    host.hidden = false;
    host.dataset.paintSeq = String((Number(host.dataset.paintSeq || 0) || 0) + 1);
    await zhfMountBilibiliMarkdown(host, { id: "ai-content", raw: md, status: "done" }, md);
  }

  function studioMessageHtml(msg) {
    const role = msg.role === "user" ? "user" : msg.role === "system" ? "system" : "assistant";
    if (role === "system") {
      return `<div class="bsb-studio-msg system">${zhfEscape(msg.content || "")}</div>`;
    }
    if (role === "user") {
      return `<div class="bsb-studio-msg user"><span class="bsb-studio-role">你</span><div class="bsb-studio-bubble">${zhfEscape(msg.content || "")}</div></div>`;
    }
    const running = msg.status === "running";
    const source = String(msg.content || "").trim();
    let body;
    if (!source) {
      body = `<div class="bsb-preprocess-reading"><article class="bsb-preprocess-block"><div class="bsb-preprocess-block-head"><span class="bsb-preprocess-block-index">01</span></div><div class="bsb-preprocess-block-body bsb-knowledge-card-body" data-studio-stream>${running ? "正在组织回答…" : ""}</div></article></div>`;
    } else if (running) {
      body = `<div class="bsb-preprocess-reading is-streaming"><article class="bsb-preprocess-block"><div class="bsb-preprocess-block-head"><span class="bsb-preprocess-block-index">01</span></div><div class="bsb-preprocess-block-body bsb-knowledge-card-body" data-studio-stream>${zhfEscape(source)}</div></article></div>`;
    } else if (typeof renderKnowledgeAnswerCards === "function") {
      body = renderKnowledgeAnswerCards(source);
    } else {
      body = `<div class="bsb-preprocess-reading"><article class="bsb-preprocess-block"><div class="bsb-preprocess-block-body bsb-knowledge-card-body">${zhfEscape(source)}</div></article></div>`;
    }
    return `<div class="bsb-studio-msg assistant" data-studio-msg="${typeof escapeAttr === "function" ? escapeAttr(msg.id || "") : zhfEscape(msg.id || "")}"><span class="bsb-studio-role">研读</span><div class="bsb-studio-bubble bsb-studio-answer">${body}</div></div>`;
  }

  async function renderStudioCanvas() {
    const root = ensurePanel();
    if (state.ui) state.ui.aiStage = "chat";
    applyAiWorkbenchStageUi();
    const host = root.querySelector('[data-role="ai-content"]');
    const meta = root.querySelector('[data-role="ai-canvas-meta"]');
    const ctx = typeof studioTranscriptContext === "function" ? studioTranscriptContext() : { source: "" };
    const route = currentRouteVideoRef();
    const pack = state.studioLastContextMeta;
    const bits = [ctx.source];
    if (route?.bvid) bits.push(route.bvid);
    if (pack?.compressed) bits.push(`字幕 ${Math.round(pack.original / 100) / 10}k→${Math.round(pack.kept / 100) / 10}k`);
    if (state.studioMemoryTurns) bits.push(`记忆 ${state.studioMemoryTurns} 轮`);
    if (meta) meta.textContent = bits.join(" · ");
    if (!host) return;
    if (!(state.studioMessages || []).length) {
      host.innerHTML = `<div class="bsb-empty"><div class="bsb-empty-ico">◎</div><strong>对着这一期提问</strong><span>像聊天一样追问正文。超长会按问题压缩，旧对话会折进记忆。输入 <code>/</code> 可压缩、看记忆或清空。</span></div>`;
      return;
    }
    host.innerHTML = `<div class="bsb-studio-thread">${state.studioMessages.map(studioMessageHtml).join("")}</div>`;
    try {
      if (typeof ensureKnowledgeRenderLibs === "function") {
        const last = [...(state.studioMessages || [])].reverse().find((m) => m.role === "assistant" && m.content);
        await ensureKnowledgeRenderLibs(last?.content || "");
      }
      if (typeof hydrateKnowledgeAnswerDom === "function") await hydrateKnowledgeAnswerDom(host);
    } catch { /* keep cards even if highlight fails */ }
    const box = root.querySelector('[data-role="ai-md"]');
    if (box) {
      state.aiProgScroll = true;
      box.scrollTop = box.scrollHeight;
      requestAnimationFrame(() => { state.aiProgScroll = false; });
    }
  }

  async function sendStudioChat(rawText) {
    const text = String(rawText || "").trim();
    if (!text || state.studioBusy) return;
    const slash = typeof parseStudioSlashInput === "function" ? parseStudioSlashInput(text) : null;
    if (slash) {
      runStudioSlash(slash.cmd.id);
      return;
    }
    const model = getStudioModelConfig();
    if (!model) {
      setStatus("没有可用 LLM。请先在设置 → LLM 填写 Base URL / API Key / Model", "err");
      return;
    }
    const ctx = studioTranscriptContext();
    if (!ctx.text) {
      setStatus("当前还没有正文，先收入后再提问", "err");
      return;
    }
    const route = currentRouteVideoRef();
    const userMsg = { id: `u-${Date.now()}`, role: "user", content: text, status: "done" };
    const botMsg = { id: `a-${Date.now()}`, role: "assistant", content: "", status: "running" };
    state.studioMessages = [...(state.studioMessages || []), userMsg, botMsg];
    persistStudioChat();
    await renderStudioCanvas();
    refreshStudioMemory();
    const packed = compressStudioTranscript(
      ctx.text,
      [text, ...(state.studioMessages || []).filter((m) => m.role === "user").slice(-3).map((m) => m.content)].join(" "),
    );
    state.studioLastContextMeta = packed;
    const history = state.studioMessages
      .filter((m) => m.role === "user" || m.role === "assistant")
      .filter((m) => m.id !== botMsg.id && m.content)
      .slice(-STUDIO_CHAT_KEEP_RECENT)
      .map((m) => ({ role: m.role, content: m.content }));
    const memory = String(state.studioMemory || "").trim();
    const system = [
      "你在帮用户研读当前这篇知乎正文。只根据提供的正文与压缩记忆回答，不编造没有的事实。",
      "简体中文。术语、命令、代码可留原文。不确定就明说。",
      "像对话一样直接答，先给结论，再补必要步骤或边界。不要复述整篇。",
      "",
      `<article>${route?.bvid || ""}</article>`,
      `<context_source>${ctx.source}${packed.compressed ? " · compressed" : ""}</context_source>`,
      memory ? `<conversation_memory>\n${memory}\n</conversation_memory>` : "",
      "<article_body>",
      packed.text,
      "</article_body>",
    ].filter(Boolean).join("\n");
    const runtime = createAiRuntime(`对话 · ${model.name || model.model}`);
    state.studioRuntime = runtime;
    state.studioBusy = true;
    refreshStudioStopUi();
    let latest = "";
    try {
      await new Promise((resolve, reject) => {
        requestChatCompletion({
          runtime,
          baseUrl: model.baseUrl,
          apiKey: model.apiKey,
          model: model.model,
          temperature: model.temperature,
          maxTokens: model.maxTokens,
          stream: model.stream !== false,
          messages: [{ role: "system", content: system }, ...history, { role: "user", content: text }],
          onStatus() {},
          onDelta(_delta, full) {
            latest = String(full || "");
            botMsg.content = latest;
            const stream = document.querySelector(`#${PANEL_ID} [data-studio-msg="${botMsg.id}"] [data-studio-stream]`);
            if (stream) stream.textContent = latest;
            else void renderStudioCanvas();
          },
          onDone(full) { latest = String(full || latest || ""); resolve(); },
          onError(error) { reject(error instanceof Error ? error : new Error(String(error || "对话失败"))); },
        });
      });
      botMsg.content = latest.trim();
      botMsg.status = "done";
      setStatus("对话已回复", "ok");
    } catch (error) {
      const stopped = !!runtime.abort;
      botMsg.content = latest.trim() || (stopped ? "已停止" : String(error?.message || error));
      botMsg.status = stopped ? "stopped" : "error";
      setStatus(stopped ? "对话已停止" : `对话失败：${error?.message || error}`, stopped ? "" : "err");
    } finally {
      state.studioBusy = false;
      state.studioRuntime = null;
      persistStudioChat();
      await renderStudioCanvas();
      refreshStudioStopUi();
    }
  }

  function harvestBvidsFromDom() {
    const seen = new Set();
    const out = [];
    document.querySelectorAll('a[href*="/answer/"], a[href*="zhuanlan.zhihu.com/p/"], a[href*="/pin/"]').forEach((a) => {
      const b = extractBvid(a.getAttribute("href") || a.href || "");
      if (b && !seen.has(b)) {
        seen.add(b);
        out.push(b);
      }
    });
    for (const card of zhfCards()) {
      const packed = zhfPackCard(card);
      if (packed.bvid && !seen.has(packed.bvid)) {
        seen.add(packed.bvid);
        out.push(packed.bvid);
      }
    }
    return out;
  }

  async function zhfFetchHtml(url) {
    if (typeof GM_xmlhttpRequest === "function") {
      const res = await new Promise((resolve, reject) => {
        GM_xmlhttpRequest({
          method: "GET",
          url,
          timeout: 30000,
          onload: resolve,
          onerror: (e) => reject(e || new Error("xhr")),
          ontimeout: () => reject(new Error("timeout")),
        });
      });
      if (res.status && res.status >= 400) throw new Error(`HTTP ${res.status}`);
      return String(res.responseText || "");
    }
    const r = await fetch(url, { credentials: "include" });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.text();
  }

  function zhfParseHtml(html, url) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const rich =
      doc.querySelector(".Post-RichText") ||
      doc.querySelector(".RichText.ztext") ||
      doc.querySelector(".RichContent-inner .RichText") ||
      doc.querySelector(".RichText") ||
      doc.querySelector("article");
    const title = (doc.querySelector("h1.QuestionHeader-title, h1.Post-Title, h1")?.textContent || "").trim();
    const author = (doc.querySelector(".AuthorInfo-name a, .ProfileHeader-name, meta[itemprop='name']")?.textContent
      || doc.querySelector("meta[itemprop='name']")?.getAttribute("content")
      || "").trim();
    const inner = rich ? rich.innerHTML : "";
    return { title, author, url, cues: zhfHtmlToCues(inner), html: inner };
  }

  async function fetchSubtitle(bvid, page = 1) {
    const id = extractBvid(bvid) || String(bvid || "").trim();
    if (!id) return { bvid: "", status: "error", error: "empty id" };
    zhfExpand(document);
    await sleep(220);
    const fromDom = zhfExtractById(id);
    if (fromDom && fromDom.cue_count) {
      return {
        bvid: id,
        aid: id,
        title: fromDom.title,
        author: fromDom.author,
        page: 1,
        status: "ok",
        cue_count: fromDom.cue_count,
        lan: "zh-CN",
        data: fromDom.data,
        source: "dom",
        url: fromDom.url,
      };
    }
    const url = zhfUrlFromId(id);
    if (!url) return { bvid: id, status: "error", error: "无法从 id 还原链接" };
    try {
      const html = await zhfFetchHtml(url);
      const parsed = zhfParseHtml(html, url);
      if (!parsed.cues.length) {
        return { bvid: id, status: "empty", title: parsed.title, author: parsed.author, page: 1 };
      }
      return {
        bvid: id,
        aid: id,
        title: parsed.title,
        author: parsed.author,
        page: 1,
        status: "ok",
        cue_count: parsed.cues.length,
        lan: "zh-CN",
        data: parsed.cues,
        source: "xhr",
        url,
      };
    } catch (e) {
      return { bvid: id, status: "error", error: `正文抓取: ${e.message || e}` };
    }
  }

  async function loadVideoAsItems(bvid, expandAllParts) {
    zhfExpand(document);
    await sleep(280);
    if (expandAllParts || detectContext(location.href).type === "selection") {
      const cards = zhfCards();
      const rawItems = cards.map((c) => {
        const p = zhfPackCard(c);
        return {
          bvid: p.bvid,
          aid: p.bvid,
          title: p.title,
          author: p.author,
          page: 1,
          part: p.zhfType,
          url: p.url,
        };
      }).filter((x) => x.bvid);
      return {
        items: attachSelectionGroupMeta(rawItems, {
          author: rawItems[0]?.author || "",
          title: document.querySelector("h1.QuestionHeader-title")?.textContent?.trim() || "当前页",
        }),
        meta: {
          title: document.querySelector("h1.QuestionHeader-title, h1.Post-Title")?.textContent?.trim() || document.title,
          author: rawItems[0]?.author || "",
          multip: rawItems.length > 1,
        },
        pages: rawItems.map((it, i) => ({ part: it.part || `p${i + 1}` })),
      };
    }
    const packed = zhfExtractById(bvid) || zhfPackStandalone() || (zhfCards()[0] ? zhfPackCard(zhfCards()[0]) : null);
    if (!packed) {
      return { items: [{ bvid, title: document.title.replace(/ - 知乎$/, ""), author: "", page: 1 }], meta: { title: document.title }, pages: [] };
    }
    return {
      items: [{
        bvid: packed.bvid || bvid,
        aid: packed.bvid || bvid,
        title: packed.title,
        author: packed.author,
        page: 1,
        part: packed.zhfType,
        url: packed.url,
      }],
      meta: { title: packed.title, author: packed.author, multip: false },
      pages: [{ part: packed.zhfType || "" }],
    };
  }

  async function zhfScrollUntilEnd() {
    let last = 0;
    let same = 0;
    const max = Math.max(8, Number(state.maxPages || 20) * 5);
    const delay = Math.max(240, Number(state.delayMs) || 400);
    for (let i = 0; i < max; i++) {
      if (state.cancelScan) break;
      window.scrollTo(0, document.body.scrollHeight);
      await sleep(delay);
      if (document.querySelector(".List-item-end, .EmptyState")) break;
      const h = document.body.scrollHeight;
      if (h === last) {
        if (++same >= 3) break;
      } else {
        same = 0;
        last = h;
      }
    }
    zhfExpand(document);
    await sleep(400);
  }

  function zhfItemsFromVisibleCards(authorHint = "") {
    zhfExpand(document);
    return zhfCards().map((c) => {
      const p = zhfPackCard(c);
      return {
        bvid: p.bvid,
        aid: p.bvid,
        title: p.title,
        author: p.author || authorHint,
        page: 1,
        part: p.zhfType,
        url: p.url,
      };
    }).filter((x) => x.bvid);
  }

  async function fetchCurrentSubtitleFast(bvid, page) {
    return fetchSubtitle(bvid, page);
  }

  async function fetchListPage(ctx, page, pageSize) {
    if (ctx.type === "user") {
      if (page > 1) return { items: [], hasMore: false, meta: {} };
      const userId = ctx.mid || zhfPeopleId();
      if (!userId) throw new Error("当前不是用户主页");
      const author = document.querySelector(".ProfileHeader-name")?.innerText || userId;
      const sec = location.pathname.endsWith("/answers") ? "answers"
        : /\/posts|\/articles/.test(location.pathname) ? "posts"
        : location.pathname.endsWith("/pins") ? "pins" : "";
      if (!sec) {
        storageSet(ZHF_CRAWL_KEY, {
          running: true,
          userId,
          username: author,
          sections: ["answers", "posts", "pins"],
          index: 0,
          saved: 0,
        });
        setTimeout(() => { location.href = `https://www.zhihu.com/people/${userId}/answers`; }, 400);
        return { items: [], hasMore: false, meta: { author, name: author, hint: "正在打开回答 / 文章 / 想法…" } };
      }
      await zhfScrollUntilEnd();
      const items = attachUserSpaceGroupMeta(zhfItemsFromVisibleCards(author), { author, mid: userId });
      return { items, hasMore: false, meta: { author, count: items.length, name: `${author} · ${sec}` } };
    }
    if (ctx.type === "selection" || ctx.type === "favorite" || ctx.type === "collection" || ctx.type === "search") {
      if (page > 1) return { items: [], hasMore: false };
      await zhfScrollUntilEnd();
      const items = zhfItemsFromVisibleCards();
      const title = document.querySelector("h1.QuestionHeader-title, h1")?.textContent?.trim() || ctx.keyword || "当前页";
      return {
        items,
        hasMore: false,
        meta: { title, keyword: ctx.keyword || "", name: title },
      };
    }
    return { items: [], hasMore: false };
  }

  function validateCtxForScan(ctx) {
    if (ctx.type === "video" || ctx.type === "selection") {
      if (!ctx.bvid && !zhfCards().length && !extractBvid(location.href) && ctx.type === "video") {
        throw new Error("这一页没有可识别的回答 / 文章 / 想法。打开一篇后再扫「当前这篇」。");
      }
    } else if (ctx.type === "user") {
      if (!ctx.mid && !zhfPeopleId()) {
        throw new Error("缺少用户。请打开某个知乎用户主页，或模式选「用户主页」");
      }
    } else if (ctx.type === "favorite" || ctx.type === "collection") {
      if (!ctx.media_id && !ctx.season_id && !zhfCards().length) {
        throw new Error("请打开收藏夹 / 问题页 / 可见列表后再扫");
      }
    } else if (ctx.type === "search") {
      if (!ctx.keyword && !zhfCards().length) {
        throw new Error("搜索需要关键词。请打开知乎搜索结果页");
      }
    } else if (ctx.type === "unknown") {
      throw new Error("未能识别页面。可手动选择：当前这篇 / 可见卡片 / 用户主页 / 收藏夹 / 搜索页");
    }
  }

  async function ensureCollectionContext(ctx) {
    if (!ctx) return ctx;
    if (ctx.type === "collection" && zhfQuestionId()) {
      ctx.season_id = ctx.season_id || zhfQuestionId();
      ctx.type = "selection";
      ctx.note = "question";
    }
    return ctx;
  }

  async function stampUgcSeasonGroupMeta(items) {
    return items || [];
  }

  async function viewDetail() {
    return { code: 0, data: { View: { title: document.title, pages: [{ part: "正文" }] } } };
  }

  function runtimeVideoView() {
    return null;
  }

  function runtimeSubtitleTracks() {
    return [];
  }

  function zhfAddItemButton(bar) {
    if (!bar || bar.querySelector("." + ZHF_BTN)) return;
    const item = bar.closest(".AnswerItem, .ArticleItem, .PinItem, .ContentItem");
    if (!item) return;
    const b = document.createElement("button");
    b.type = "button";
    b.className = ZHF_BTN;
    b.textContent = "收入知环";
    b.addEventListener("click", async (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      try {
        ensurePanel();
        const packed = zhfPackCard(item);
        if (!packed.bvid) throw new Error("没有 id");
        const existing = state.items.find((x) => routeVideoKey(x.bvid, x.page || 1) === routeVideoKey(packed.bvid, 1));
        if (existing) {
          existing.title = packed.title || existing.title;
          existing.author = packed.author || existing.author;
          existing.data = packed.data;
          existing.cue_count = packed.cue_count;
          existing.subStatus = packed.subStatus;
          existing.url = packed.url;
        } else {
          state.items.unshift({
            ...packed,
            selected: true,
            error: "",
            sources: ["卡片收入"],
          });
        }
        rememberTranscriptItem(state.items.find((x) => x.bvid === packed.bvid) || packed);
        renderList();
        refreshContextUI();
        b.textContent = "已收入";
        setStatus(`已收入 ${packed.title || packed.bvid}`, "ok");
        if (state.autoAnalyzeEnabled && packed.subStatus === "ok") {
          scheduleAutoAnalyze(state.items.find((x) => x.bvid === packed.bvid), routeVideoKey(packed.bvid, 1), "card-button", 180);
        }
      } catch (err) {
        b.textContent = "失败";
        setStatus(err.message || "收入失败", "err");
      }
      setTimeout(() => { b.textContent = "收入知环"; }, 1600);
    });
    bar.appendChild(b);
  }

  function zhfScanButtons() {
    document.querySelectorAll(".ContentItem-actions").forEach(zhfAddItemButton);
    document.querySelectorAll("." + ZHF_BTN).forEach((btn) => {
      const card = btn.closest(".AnswerItem, .ArticleItem, .PinItem, .ContentItem");
      const id = card?.dataset?.zhfId || "";
      btn.classList.toggle("is-on", !!(id && zhfIsCurrentEntry(id)));
    });
  }

  async function zhfResumePeopleCrawl() {
    const job = storageGet(ZHF_CRAWL_KEY, null);
    if (!job || !job.running) return;
    const uid = zhfPeopleId();
    if (job.userId && uid && job.userId !== uid) {
      storageSet(ZHF_CRAWL_KEY, { ...job, running: false });
      return;
    }
    const expected = (job.sections || [])[job.index];
    const sec = location.pathname.endsWith("/answers") ? "answers"
      : /\/posts|\/articles/.test(location.pathname) ? "posts"
      : location.pathname.endsWith("/pins") ? "pins" : "";
    if (expected && sec !== expected) {
      location.href = `https://www.zhihu.com/people/${job.userId}/${expected}`;
      return;
    }
    try {
      setWorkspace("subs", { silent: true });
      document.getElementById(PANEL_ID)?._bsbSetOpen?.(true);
      await doScan();
    } catch (e) {
      console.warn("[zhihuan] resume crawl", e);
    }
    job.index += 1;
    if (job.index >= (job.sections || []).length) {
      storageSet(ZHF_CRAWL_KEY, { ...job, running: false });
      setStatus(`${job.username || job.userId} 主页全收完成`, "ok");
      return;
    }
    storageSet(ZHF_CRAWL_KEY, job);
    location.href = `https://www.zhihu.com/people/${job.userId}/${job.sections[job.index]}`;
  }

  function zhfAdoptDisplayIfEmpty(id) {
    const clean = extractBvid(id) || zhfStripPage(id);
    if (!clean) return false;
    if (state.zhfDisplayKey) return false;
    state.zhfDisplayKey = routeVideoKey(clean, 1);
    zhfPinItemId(clean);
    return true;
  }

  function zhfLiveOwnerKey() {
    const fromVars = String(state.aiSessionInput?.vars?.bvid || "").split(",")[0].trim();
    if (fromVars) {
      const id = extractBvid(fromVars) || fromVars;
      return routeVideoKey(id, 1);
    }
    const order = Array.isArray(state.aiRunOrder) ? state.aiRunOrder : [];
    for (const id of order) {
      const run = state.aiRuns?.get?.(id);
      if (run?.zhfOwnerKey) return run.zhfOwnerKey;
    }
    return "";
  }

  function zhfSnapHasPaint(snap) {
    const runs = snap?.aiRunOrder || [];
    return runs.some((id) => {
      const run = snap.aiRuns instanceof Map ? snap.aiRuns.get(id) : null;
      return !!run && (run.status === "done" || String(run.raw || "").trim().length > 0);
    });
  }

  function zhfLiveHasPaint() {
    const order = Array.isArray(state.aiRunOrder) ? state.aiRunOrder : [];
    return order.some((id) => {
      const run = state.aiRuns?.get?.(id);
      return !!run && (run.status === "done" || String(run.raw || "").trim().length > 0);
    });
  }

  function zhfPrunePanes(keepIds) {
    const shell = zhfEnsureShell();
    if (!shell) return;
    const keep = new Set((keepIds || []).map((id) => String(id)));
    shell.panes.querySelectorAll("[data-zhf-pane]").forEach((pane) => {
      if (!keep.has(String(pane.dataset.zhfPane || ""))) pane.remove();
    });
  }

  function zhfRevealDisplayedResults(opts = {}) {
    const fromSwitch = !!opts.fromSwitch;
    const hasRuns = !!(state.aiRunOrder || []).length;
    const hasPaint = zhfLiveHasPaint();
    if (!hasRuns && !hasPaint) {
      if (fromSwitch) {
        if (state.ui) state.ui.aiStage = "preprocess";
        state.aiViewingPreprocess = true;
        if (typeof applyAiWorkbenchStageUi === "function") applyAiWorkbenchStageUi();
        zhfSyncShell();
        if (typeof renderPreprocessCanvas === "function") void renderPreprocessCanvas();
      }
      return;
    }
    const stage = typeof currentAiWorkbenchStage === "function" ? currentAiWorkbenchStage() : "";
    if (fromSwitch || stage === "postprocess" || hasPaint) {
      if (state.ui) state.ui.aiStage = "postprocess";
      state.aiViewingPreprocess = false;
      if (typeof applyAiWorkbenchStageUi === "function") applyAiWorkbenchStageUi();
      zhfSyncShell();
      if (typeof renderAiResultTabs === "function") renderAiResultTabs();
      const preferred = state.aiRuns.get(state.aiActiveRunId)
        || state.aiRuns.get((state.aiRunOrder || [])[0])
        || null;
      if (preferred) zhfSelectRun(preferred.id);
      else if (typeof renderPostprocessCanvas === "function") renderPostprocessCanvas();
    }
  }

  function zhfHydrateDisplayedSession() {
    const key = state.zhfDisplayKey
      || (state.transcriptItem?.bvid ? routeVideoKey(state.transcriptItem.bvid, state.transcriptItem.page || 1) : "");
    if (!key) return;
    if (!state.zhfDisplayKey) state.zhfDisplayKey = key;
    const snap = state.zhfSessions.get(key);
    if (!snap) return;
    const owner = zhfLiveOwnerKey();
    if (owner && owner !== key) {
      zhfParkLiveSession();
      zhfApplySession(snap);
      return;
    }
    const liveEmpty = !state.aiRunOrder?.length && !state.preprocessRun?.text && !state.aiSessionInput?.vars?.processedSubtitle;
    if (liveEmpty) zhfApplySession(snap);
  }

  function zhfCatalogInit() {
    if (!Array.isArray(state.zhfCatalog)) state.zhfCatalog = [];
    if (!Array.isArray(state.zhfQueue)) state.zhfQueue = [];
    if (!(state.zhfSessions instanceof Map)) state.zhfSessions = new Map();
    if (!state.zhfDisplayKey) {
      const id = extractBvid(location.href) || state.zhfPinnedItemId || "";
      if (id) state.zhfDisplayKey = routeVideoKey(id, 1);
    }
  }

  function zhfQueueLimit() {
    const raw = Number(state.preprocessConcurrency);
    if (!Number.isFinite(raw)) return 10;
    return Math.max(1, Math.min(10, Math.floor(raw)));
  }

  function zhfAcquireSlot() {
    const limit = zhfQueueLimit();
    if ((Number(state.zhfSlotUsed) || 0) < limit) {
      state.zhfSlotUsed = (Number(state.zhfSlotUsed) || 0) + 1;
      return Promise.resolve();
    }
    if (!Array.isArray(state.zhfSlotWait)) state.zhfSlotWait = [];
    return new Promise((resolve) => { state.zhfSlotWait.push(resolve); });
  }

  function zhfReleaseSlot() {
    const wait = Array.isArray(state.zhfSlotWait) ? state.zhfSlotWait : [];
    if (wait.length) {
      const next = wait.shift();
      next();
      return;
    }
    state.zhfSlotUsed = Math.max(0, (Number(state.zhfSlotUsed) || 1) - 1);
    zhfKickQueue();
  }

  function zhfChunkWorkerCount() {
    const limit = zhfQueueLimit();
    const inflight = Math.max(1, Number(state.zhfInflight) || 1);
    return Math.max(1, Math.min(limit, Math.floor(limit / inflight)));
  }

  function zhfPostprocessRank(run) {
    const id = String(run?.promptId || "");
    const name = String(run?.promptName || "");
    if (id === DEFAULT_PROMPT_ID || /mermaid-learning-map/i.test(id)) return 0;
    if (/mermaid|图谱/i.test(name) && !/html|阅读页|folio/i.test(name)) return 0;
    if (id === DEFAULT_HTML_FOLIO_PROMPT_ID || /html-reading-folio/i.test(id)) return 1;
    if (/html|阅读页|folio/i.test(name)) return 1;
    return 2;
  }

  async function runAiPostprocessRuns(runIds, vars, commonMeta) {
    const runs = (runIds || []).map((id) => state.aiRuns.get(id)).filter(Boolean);
    if (!runs.length) return;
    setStatus("后处理 · Mermaid 与 HTML 同时生成");
    await Promise.allSettled(runs.map(async (run) => {
      if (state.aiAbort) return;
      await zhfAcquireSlot();
      try {
        return await runAiProfile(run, vars, run.promptProfile, commonMeta);
      } finally {
        zhfReleaseSlot();
      }
    }));
  }

  function zhfPaintPreprocessProgress(itemKey, pre) {
    if (state.zhfDisplayKey !== itemKey) return;
    state.preprocessRun = pre;
    const root = document.getElementById(PANEL_ID);
    if (!root) return;
    const status = root.querySelector('[data-role="ai-preprocess-status"]');
    if (status) status.textContent = pre.statusText || "处理中";
    const meta = root.querySelector('[data-role="ai-canvas-meta"]');
    if (meta && typeof currentAiWorkbenchStage === "function" && currentAiWorkbenchStage() === "preprocess") {
      meta.textContent = pre.statusText || "AI 处理正文";
    }
    if (typeof currentAiWorkbenchStage !== "function") return;
    if (currentAiWorkbenchStage() === "preprocess" && state.aiInputView === "processed") {
      if (pre.busy) {
        const content = root.querySelector('[data-role="ai-content"]');
        if (content) {
          const step = pre.stage === "preprocess" || pre.stage === "preprocess-cache" ? 2 : pre.stage === "postprocess" || pre.stage === "done" ? 3 : 1;
          const hint = content.querySelector("[data-zhf-progress-text]");
          if (hint) {
            hint.textContent = pre.statusText || "处理中";
            content.querySelectorAll(".zhf-rail-steps i").forEach((dot, idx) => {
              const n = idx + 1;
              dot.className = n < step ? "is-done" : n === step ? "is-on" : "";
            });
          } else {
            content.innerHTML = `<div class="bsb-empty"><div class="bsb-empty-ico">◌</div><strong>AI 处理正文</strong><span data-zhf-progress-text>${zhfEscape(pre.statusText || "处理中")}</span><span class="zhf-rail-steps" aria-hidden="true">${[1, 2, 3].map((n) => `<i class="${n < step ? "is-done" : n === step ? "is-on" : ""}"></i>`).join("")}</span></div>`;
          }
        }
      } else if ((pre.text || pre.raw) && typeof renderPreprocessCanvas === "function") {
        void renderPreprocessCanvas();
      }
    }
    if (currentAiWorkbenchStage() === "postprocess" && pre.stage === "done" && typeof renderPostprocessCanvas === "function") {
      renderPostprocessCanvas();
    }
  }

  function zhfSetJobProgress(itemKey, patch, opts = {}) {
    if (!itemKey) return;
    zhfCatalogInit();
    const snap = state.zhfSessions.get(itemKey) || {
      updatedAt: Date.now(),
      aiRuns: new Map(),
      aiRunOrder: [],
      aiSessionInput: null,
      preprocessRun: null,
    };
    const prev = snap.preprocessRun || {};
    snap.preprocessRun = {
      ...prev,
      busy: patch.busy != null ? !!patch.busy : !!prev.busy,
      status: patch.status || prev.status || "running",
      statusText: patch.statusText || prev.statusText || "",
      stage: patch.stage || prev.stage || "",
      completedChunks: patch.completedChunks != null ? patch.completedChunks : prev.completedChunks,
      totalChunks: patch.totalChunks != null ? patch.totalChunks : prev.totalChunks,
      raw: patch.raw !== undefined ? patch.raw : prev.raw,
      text: patch.text !== undefined ? patch.text : prev.text,
    };
    snap.updatedAt = Date.now();
    state.zhfSessions.set(itemKey, snap);
    const entry = (state.zhfCatalog || []).find((e) => e.id === zhfStripPage(itemKey) || e.key === itemKey);
    if (entry && entry.status === "running") {
      entry.stageText = snap.preprocessRun.statusText;
      entry.stage = snap.preprocessRun.stage;
    }
    zhfPaintPreprocessProgress(itemKey, snap.preprocessRun);
    if (opts.rail === "full") zhfScheduleRail();
    else zhfPatchRailEntry(zhfStripPage(itemKey));
  }

  function zhfCommitJobSnap(itemKey, snap) {
    if (!itemKey || !snap) return;
    zhfCatalogInit();
    snap.updatedAt = Date.now();
    state.zhfSessions.set(itemKey, snap);
    zhfEvictMemorySessions(itemKey);
    void zhfPersistSession(itemKey, snap);
    if (state.zhfDisplayKey !== itemKey) return;
    zhfApplySession(snap);
    zhfRevealDisplayedResults();
  }

  function zhfBuildTaskPlans() {
    const profiles = state.aiProfiles?.length ? state.aiProfiles : loadAiProfiles();
    const promptLibrary = typeof loadPromptProfiles === "function" ? loadPromptProfiles() : { prompts: state.promptProfiles || [] };
    const configured = (typeof currentPostTasks === "function" ? currentPostTasks() : []).filter((t) => t.enabled !== false);
    const profileMap = new Map(profiles.map((p) => [p.id, p]));
    const plans = configured.map((task) => {
      const prompt = (promptLibrary.prompts || []).find((p) => p.id === task.promptId && p.stage === "postprocess") || null;
      const models = (task.modelIds || []).map((id) => profileMap.get(id)).filter((p) => p?.enabled && p.apiKey && p.baseUrl && p.model);
      return { task, prompt, models };
    }).filter((plan) => plan.prompt && (String(plan.prompt.systemPrompt || "").trim() || String(plan.prompt.userPromptTemplate || "").trim()) && plan.models.length);
    return { profiles, promptLibrary, plans };
  }

  async function zhfRequestIsolatedChunk(job, cfg, prompt, settings, workerId) {
    let lastError = null;
    for (let attempt = 0; attempt <= settings.retries; attempt++) {
      if (state.aiAbort) throw new Error("用户停止");
      const runtime = createAiRuntime(`PRE ${job.item.bvid} ${job.chunkIndex + 1}`);
      runtime.zhfSilent = true;
      runtime.zhfOwnerKey = job.itemKey || routeVideoKey(job.item.bvid, job.item.page || 1);
      const vars = {
        title: job.item.title || "",
        bvid: `${job.item.bvid || ""}${(job.item.page || 1) > 1 ? ` P${job.item.page}` : ""}`,
        author: job.item.author || "",
        subtitle: job.chunk.text,
        rawSubtitle: job.raw,
        chunkIndex: job.chunkIndex + 1,
        chunkCount: job.chunkCount,
        chunkStart: formatClock(job.chunk.chunkStartSec),
        coreStart: formatClock(job.chunk.coreStartSec),
        chunkEnd: formatClock(job.chunk.endSec),
      };
      const attemptSuffix = attempt ? ` · 重试 ${attempt}/${settings.retries}` : "";
      const label = `${job.item.bvid} · 块 ${job.chunkIndex + 1}/${job.chunkCount} · W${workerId}${attemptSuffix}`;
      try {
        await zhfAcquireSlot();
        try {
          return await requestPreprocessChunk(runtime, cfg, prompt, vars, label);
        } finally {
          zhfReleaseSlot();
          if (typeof abortPreprocessChildRuntime === "function") abortPreprocessChildRuntime(runtime);
        }
      } catch (error) {
        lastError = error;
        if (state.aiAbort || /用户停止|abort/i.test(String(error?.message || error))) throw error;
        if (attempt >= settings.retries) break;
        await sleep(Math.min(2500, 600 * (attempt + 1)));
      }
    }
    throw lastError || new Error("预处理分块失败");
  }

  async function zhfPreprocessIsolated(item, prompt, cfg, itemKey) {
    const settings = currentPreprocessSettings();
    const raw = cuesToAiText(item.data || [], item.bvid, item.page || 1);
    const cacheKey = preprocessCacheKey(item, raw, prompt, cfg, settings);
    const cached = state.forcePreprocessOnce ? null : await persistentCacheRead(cacheKey);
    if (cached?.value?.text) {
      item.preprocessedText = String(cached.value.text);
      zhfSetJobProgress(itemKey, {
        busy: false,
        status: "done",
        stage: "preprocess-cache",
        statusText: "预处理命中缓存",
        raw: item.preprocessedText,
        text: item.preprocessedText,
      });
      return item.preprocessedText;
    }
    const chunks = splitCuesForPreprocess(item, settings);
    if (!chunks.length) {
      item.preprocessedText = raw;
      return raw;
    }
    const outputs = new Array(chunks.length);
    const jobs = chunks.map((chunk, chunkIndex) => ({
      item,
      itemKey,
      raw,
      chunk,
      chunkIndex,
      chunkCount: chunks.length,
    }));
    zhfSetJobProgress(itemKey, {
      busy: true,
      status: "running",
      stage: "preprocess",
      statusText: `预处理 · 0/${chunks.length} 块`,
      completedChunks: 0,
      totalChunks: chunks.length,
    });
    let done = 0;
    await runPreprocessWorkerPool(jobs, zhfChunkWorkerCount(), async (job, workerId) => {
      outputs[job.chunkIndex] = await zhfRequestIsolatedChunk(job, cfg, prompt, settings, workerId);
      done += 1;
      zhfSetJobProgress(itemKey, {
        busy: true,
        status: "running",
        stage: "preprocess",
        statusText: `预处理 · ${done}/${chunks.length} 块`,
        completedChunks: done,
        totalChunks: chunks.length,
      }, { rail: done === chunks.length || done % 2 === 0 });
    });
    const text = stitchPreprocessChunks(chunks, outputs);
    item.preprocessedText = text;
    persistentCacheWrite(cacheKey, {
      text,
      bvid: item.bvid,
      page: item.page || 1,
      model: cfg.model,
      chunkSettings: settings,
      chunkCount: chunks.length,
    }, PREPROCESS_CACHE_TTL_MS).catch(() => {});
    return text;
  }

  async function zhfRunSlotProfile(run, vars, promptProfile, commonMeta, itemKey) {
    const cfg = run.config;
    run.abort = false;
    run.busy = true;
    run.status = "running";
    run.statusText = `正在连接 · max_tokens=${cfg.maxTokens}`;
    run.startedAt = Date.now();
    run.sourceBvids = [...(commonMeta.sourceBvids || [])];
    run.zhfOwnerKey = itemKey;
    const messages = buildAiMessagesForProfile(cfg, vars, promptProfile);
    if (!messages.length) {
      run.busy = false;
      run.status = "error";
      run.statusText = "提示词为空";
      run.error = "当前提示词没有可发送内容";
      return run;
    }
    await zhfAcquireSlot();
    try {
      await new Promise((resolve, reject) => {
        requestChatCompletion({
          runtime: run,
          baseUrl: cfg.baseUrl,
          apiKey: cfg.apiKey,
          model: cfg.model,
          temperature: cfg.temperature,
          maxTokens: cfg.maxTokens,
          messages,
          stream: cfg.stream !== false,
          onStatus(msg) { run.statusText = msg; },
          onDelta(_delta, full) {
            run.raw = typeof sanitizeMermaidTimestampCitationsInMarkdown === "function"
              ? sanitizeMermaidTimestampCitationsInMarkdown(full)
              : String(full || "");
          },
          onDone(full) {
            const text = String(full || run.raw || "");
            run.raw = typeof sanitizeMermaidTimestampCitationsInMarkdown === "function"
              ? sanitizeMermaidTimestampCitationsInMarkdown(text)
              : text;
            resolve();
          },
          onError(err) {
            reject(err instanceof Error ? err : new Error(String(err || "AI 请求失败")));
          },
        });
      });
      if (run.abort || state.aiAbort) {
        run.busy = false;
        run.status = "stopped";
        run.statusText = "已停止";
        run.finishedAt = Date.now();
        return run;
      }
      run.busy = false;
      run.status = "done";
      run.statusText = `完成 · ${String(run.raw || "").length} 字符`;
      run.finishedAt = Date.now();
      if (state.zhfDisplayKey === itemKey && run.id === state.aiActiveRunId && currentAiWorkbenchStage() === "postprocess" && run.raw) {
        await renderAiMarkdown(run.raw, { streaming: false });
      }
    } catch (error) {
      const message = String(error?.message || error || "未知错误");
      run.busy = false;
      run.status = /用户停止|abort/i.test(message) ? "stopped" : "error";
      run.statusText = run.status === "stopped" ? "已停止" : `失败 · ${message.slice(0, 80)}`;
      run.error = run.status === "error" ? message : "";
      run.finishedAt = Date.now();
      if (run.status === "error") throw error;
    } finally {
      zhfReleaseSlot();
    }
    return run;
  }

  async function zhfRunIsolatedPipeline(item) {
    if (!item) throw new Error("没有篇目");
    const itemKey = routeVideoKey(item.bvid, item.page || 1);
    zhfAdoptDisplayIfEmpty(item.bvid);
    return await zhfRunIsolatedPipelineBody(item, itemKey);
  }

  async function zhfRunIsolatedPipelineBody(item, itemKey) {
    const { profiles, promptLibrary, plans } = zhfBuildTaskPlans();
    if (!plans.length) throw new Error("没有可运行的后处理产物");
    const preprocessPrompt = (promptLibrary.prompts || []).find((p) => p.id === state.activePrePromptId && p.stage === "preprocess") || null;
    const preprocessConfig = state.preprocessEnabled && typeof getPreprocessModelConfig === "function"
      ? getPreprocessModelConfig(profiles)
      : null;
    if (state.preprocessEnabled && (!preprocessPrompt || !preprocessConfig)) {
      throw new Error("预处理已开启，但 Prompt / 模型不完整");
    }
    zhfSetJobProgress(itemKey, {
      busy: true,
      status: "running",
      stage: "capture",
      statusText: "准备正文",
    });
    const rawBuilt = typeof buildSubtitlePayload === "function" ? buildSubtitlePayload([item]) : cuesToAiText(item.data || [], item.bvid, item.page || 1);
    let stageInput = rawBuilt;
    zhfSetJobProgress(itemKey, {
      busy: true,
      status: "running",
      stage: "raw-ready",
      statusText: "原始正文已就绪",
      raw: rawBuilt,
    });
    if (state.preprocessEnabled) {
      stageInput = await zhfPreprocessIsolated(item, preprocessPrompt, preprocessConfig, itemKey);
    }
    const cut = truncateForAi(stageInput, MAX_SUBTITLE_CHARS);
    const vars = {
      title: item.title || "",
      bvid: item.bvid,
      author: item.author || "",
      subtitle: cut.text,
      rawSubtitle: rawBuilt,
      processedSubtitle: state.preprocessEnabled ? stageInput : "",
    };
    const commonMeta = {
      sourceBvids: [item.bvid],
      truncated: !!cut.truncated,
      readyCount: 1,
      preprocessEnabled: !!state.preprocessEnabled,
    };
    const sessionId = `zhf-${String(item.bvid || "").replace(/[^\w-]+/g, "")}-${Date.now().toString(36)}`;
    const aiRuns = new Map();
    const aiRunOrder = [];
    for (const plan of plans) {
      for (const profile of plan.models) {
        const run = createAiRun(profile, sessionId, plan.task, plan.prompt);
        run.zhfOwnerKey = itemKey;
        aiRuns.set(run.id, run);
        aiRunOrder.push(run.id);
      }
    }
    const snap = {
      updatedAt: Date.now(),
      aiRuns,
      aiRunOrder,
      aiSessionInput: { sessionId, vars, preprocessEnabled: !!state.preprocessEnabled, commonMeta },
      preprocessRun: {
        raw: stageInput,
        text: stageInput,
        status: "done",
        busy: false,
        statusText: "完成",
      },
      aiActiveRunId: aiRunOrder[0] || "",
      aiActiveTaskId: plans[0]?.task?.id || "",
      aiRaw: "",
      aiRenderedText: "",
      aiPendingText: "",
      aiInputView: state.preprocessEnabled ? "processed" : "raw",
      aiViewingPreprocess: false,
    };
    zhfCommitJobSnap(itemKey, snap);
    zhfSetJobProgress(itemKey, {
      busy: false,
      status: "done",
      stage: "postprocess",
      statusText: "预处理完成 · 后处理 Mermaid / HTML 同时生成",
      raw: stageInput,
      text: stageInput,
    });
    const postRuns = aiRunOrder.map((id) => aiRuns.get(id)).filter(Boolean);
    await Promise.allSettled(postRuns.map((run) => {
      if (state.aiAbort) return Promise.resolve();
      return zhfRunSlotProfile(run, vars, run.promptProfile, commonMeta, itemKey);
    }));
    zhfSetJobProgress(itemKey, {
      busy: false,
      status: "done",
      stage: "done",
      statusText: "预处理完成 · 后处理已结束",
      raw: stageInput,
      text: stageInput,
    });
    zhfCommitJobSnap(itemKey, snap);
    return snap;
  }

  function zhfSessionCacheKey(itemKey) {
    return `zhf-session:${itemKey}`;
  }

  function zhfReadLiveSnap() {
    return {
      updatedAt: Date.now(),
      aiRuns: state.aiRuns,
      aiRunOrder: Array.isArray(state.aiRunOrder) ? state.aiRunOrder.slice() : [],
      aiSessionInput: state.aiSessionInput,
      preprocessRun: state.preprocessRun,
      aiActiveRunId: state.aiActiveRunId,
      aiActiveTaskId: state.aiActiveTaskId,
      aiRaw: state.aiRaw,
      aiRenderedText: state.aiRenderedText,
      aiPendingText: state.aiPendingText,
      aiInputView: state.aiInputView,
      aiViewingPreprocess: state.aiViewingPreprocess,
    };
  }

  function zhfCompactSnap(key, snap) {
    const runs = [];
    for (const id of snap.aiRunOrder || []) {
      const run = snap.aiRuns instanceof Map ? snap.aiRuns.get(id) : null;
      if (!run) continue;
      runs.push({
        id: run.id,
        taskId: run.taskId || "",
        profileId: run.profileId || "",
        promptId: run.promptId || "",
        promptName: run.promptName || "",
        modelName: run.config?.name || run.config?.model || "",
        raw: String(run.raw || ""),
        status: run.status || "",
        statusText: run.statusText || "",
      });
    }
    const budget = 180000;
    let total = runs.reduce((n, run) => n + run.raw.length, 0);
    if (total > budget) {
      const scale = budget / total;
      runs.forEach((run) => {
        const keep = Math.max(2000, Math.floor(run.raw.length * scale));
        if (run.raw.length > keep) run.raw = `${run.raw.slice(0, keep)}\n\n…(缓存截断)`;
      });
    }
    return {
      key,
      updatedAt: Date.now(),
      preprocessText: String(snap.preprocessRun?.raw || snap.aiSessionInput?.vars?.processedSubtitle || ""),
      preprocessEnabled: !!(snap.preprocessRun || snap.aiSessionInput?.preprocessEnabled),
      inputView: snap.aiInputView || "raw",
      activeRunId: snap.aiActiveRunId || "",
      activeTaskId: snap.aiActiveTaskId || "",
      runs,
    };
  }

  function zhfHydrateSnap(compact) {
    const aiRuns = new Map();
    const aiRunOrder = [];
    for (const rec of compact?.runs || []) {
      aiRuns.set(rec.id, {
        id: rec.id,
        profileId: rec.profileId,
        taskId: rec.taskId,
        promptId: rec.promptId,
        promptName: rec.promptName,
        config: { name: rec.modelName, model: rec.modelName },
        raw: rec.raw || "",
        status: rec.status || "done",
        statusText: rec.statusText || "缓存",
        busy: false,
        error: "",
        sourceBvids: [],
        abort: false,
        zhfOwnerKey: compact?.key || "",
      });
      aiRunOrder.push(rec.id);
    }
    const processed = String(compact?.preprocessText || "");
    return {
      updatedAt: compact?.updatedAt || Date.now(),
      aiRuns,
      aiRunOrder,
      aiSessionInput: processed
        ? { vars: { processedSubtitle: processed, subtitle: processed, rawSubtitle: "", bvid: zhfStripPage(compact?.key || "") }, preprocessEnabled: !!compact.preprocessEnabled }
        : null,
      preprocessRun: processed
        ? { raw: processed, text: processed, status: "done", busy: false, statusText: "缓存" }
        : null,
      aiActiveRunId: compact?.activeRunId || aiRunOrder[0] || "",
      aiActiveTaskId: compact?.activeTaskId || "",
      aiRaw: aiRuns.get(compact?.activeRunId || aiRunOrder[0])?.raw || "",
      aiRenderedText: "",
      aiPendingText: "",
      aiInputView: compact?.inputView || "raw",
      aiViewingPreprocess: false,
    };
  }

  function zhfLiveSessionKeys() {
    const keys = [state.zhfDisplayKey];
    for (const entry of state.zhfCatalog || []) {
      if (entry.status === "running") keys.push(entry.key || routeVideoKey(entry.id, 1));
    }
    return keys.filter(Boolean);
  }

  function zhfEvictMemorySessions(keepKey) {
    const keep = new Set([keepKey, ...zhfLiveSessionKeys()]);
    const entries = [...state.zhfSessions.entries()];
    if (entries.length <= 24) return;
    entries
      .filter(([key]) => !keep.has(key))
      .sort((a, b) => (a[1]?.updatedAt || 0) - (b[1]?.updatedAt || 0))
      .slice(0, entries.length - 24)
      .forEach(([key]) => state.zhfSessions.delete(key));
  }

  async function zhfListSessionCache() {
    if (typeof openCacheDatabase !== "function") return [];
    try {
      const db = await openCacheDatabase();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(CACHE_STORE_NAME, "readonly");
        const req = tx.objectStore(CACHE_STORE_NAME).openCursor();
        const out = [];
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) return resolve(out);
          if (String(cursor.key).startsWith("zhf-session:")) out.push(cursor.value);
          cursor.continue();
        };
        req.onerror = () => reject(req.error);
      });
    } catch {
      return [];
    }
  }

  async function zhfEvictPersistSessions() {
    const recs = await zhfListSessionCache();
    const keep = zhfLiveSessionKeys().map((key) => zhfSessionCacheKey(key));
    const overflow = recs.length - 24;
    if (overflow <= 0) return;
    recs
      .filter((rec) => !keep.includes(rec.key))
      .sort((a, b) => (a.value?.updatedAt || a.updatedAt || 0) - (b.value?.updatedAt || b.updatedAt || 0))
      .slice(0, overflow)
      .forEach((rec) => persistentCacheDelete(rec.key).catch(() => {}));
  }

  async function zhfFlushPersistSession(key, snap) {
    if (typeof persistentCacheWrite !== "function" || !key || !snap) return;
    const compact = zhfCompactSnap(key, snap);
    if (!compact.runs.length && !compact.preprocessText) return;
    await persistentCacheWrite(zhfSessionCacheKey(key), compact, PREPROCESS_CACHE_TTL_MS);
    await zhfEvictPersistSessions();
  }

  function zhfPersistSession(key, snap) {
    if (!key || !snap) return;
    if (!(state.zhfPersistTimers instanceof Map)) state.zhfPersistTimers = new Map();
    const prev = state.zhfPersistTimers.get(key);
    if (prev) clearTimeout(prev);
    state.zhfPersistTimers.set(key, window.setTimeout(() => {
      state.zhfPersistTimers.delete(key);
      const live = state.zhfSessions.get(key) || snap;
      void zhfFlushPersistSession(key, live);
    }, 700));
  }

  async function zhfLoadSession(key) {
    zhfCatalogInit();
    if (state.zhfSessions.has(key)) return state.zhfSessions.get(key);
    if (typeof persistentCacheRead !== "function") return null;
    const record = await persistentCacheRead(zhfSessionCacheKey(key));
    const compact = record?.value;
    if (!compact?.runs?.length && !compact?.preprocessText) return null;
    const snap = zhfHydrateSnap(compact);
    state.zhfSessions.set(key, snap);
    zhfEvictMemorySessions(key);
    return snap;
  }

  function zhfParkLiveSession() {
    const displayKey = state.zhfDisplayKey || zhfSessionRouteKey();
    if (!displayKey || displayKey === "zhihuan:active") return;
    zhfCatalogInit();
    const owner = zhfLiveOwnerKey();
    const key = owner && owner !== displayKey ? owner : displayKey;
    const existing = state.zhfSessions.get(key);
    if (!zhfLiveHasPaint() && zhfSnapHasPaint(existing)) return;
    const snap = zhfReadLiveSnap();
    state.zhfSessions.set(key, snap);
    zhfEvictMemorySessions(key);
    void zhfPersistSession(key, snap);
  }

  function zhfApplySession(snap, ownerKey) {
    const empty = !snap;
    state.aiRuns = !empty && snap.aiRuns instanceof Map ? snap.aiRuns : new Map();
    state.aiRunOrder = !empty && Array.isArray(snap.aiRunOrder) ? snap.aiRunOrder.slice() : [];
    state.aiSessionInput = empty ? null : snap.aiSessionInput || null;
    state.preprocessRun = empty ? null : snap.preprocessRun || null;
    state.aiActiveRunId = empty ? "" : snap.aiActiveRunId || "";
    state.aiActiveTaskId = empty ? "" : snap.aiActiveTaskId || "";
    state.aiRaw = empty ? "" : snap.aiRaw || "";
    state.aiRenderedText = empty ? "" : snap.aiRenderedText || "";
    state.aiPendingText = empty ? "" : snap.aiPendingText || "";
    state.aiInputView = empty ? "raw" : snap.aiInputView || "raw";
    state.aiViewingPreprocess = empty ? false : !!snap.aiViewingPreprocess;
    const stamp = ownerKey || state.zhfDisplayKey || "";
    if (!empty && stamp && state.aiRuns instanceof Map) {
      for (const run of state.aiRuns.values()) {
        if (run && !run.zhfOwnerKey) run.zhfOwnerKey = stamp;
      }
      if (state.aiSessionInput?.vars && !state.aiSessionInput.vars.bvid) {
        state.aiSessionInput.vars.bvid = zhfStripPage(stamp);
      }
    }
  }

  function zhfPanelIsOpen() {
    return typeof panelIsVisiblyOpen === "function" && panelIsVisiblyOpen();
  }

  function zhfOpenLikeCtrlB() {
    const root = typeof ensurePanel === "function" ? ensurePanel() : document.getElementById(PANEL_ID);
    if (!root) return;
    const config = state.shortcutConfig || (typeof loadShortcutSettings === "function" ? loadShortcutSettings() : {});
    if (typeof applyShortcutSummonLayout === "function") {
      applyShortcutSummonLayout(config.summonLayout || "remember");
    }
    root._bsbSetOpen?.(true);
    if (state.ui?.dock) {
      state.ui.dockExpanded = true;
      if (typeof applyPanelGeometry === "function") applyPanelGeometry();
    }
    if (typeof setWorkspace === "function") setWorkspace("ai");
  }

  function zhfIsCurrentEntry(id) {
    const display = String(state.zhfDisplayKey || "");
    const item = String(id || "");
    if (!display || !item) return false;
    return display === routeVideoKey(item, 1) || display === item || zhfStripPage(display) === item;
  }

  function zhfApplyDisplay(key) {
    zhfCatalogInit();
    state.zhfDisplayKey = key;
    const id = zhfStripPage(key);
    zhfPinItemId(id);
    const item = (state.items || []).find((it) => routeVideoKey(it.bvid, it.page || 1) === key) || null;
    if (item) rememberTranscriptItem(item, { pin: true });
    const snap = state.zhfSessions.get(key) || null;
    if (snap) zhfApplySession(snap);
    else {
      zhfApplySession(null);
      void zhfLoadSession(key).then((loaded) => {
        if (loaded && state.zhfDisplayKey === key) {
          zhfApplySession(loaded);
          zhfPrunePanes(state.aiRunOrder);
          zhfRevealDisplayedResults({ fromSwitch: true });
          zhfRenderRail();
        }
      });
    }
    try {
      ensurePanel();
      setWorkspace("ai", { silent: true });
      zhfPrunePanes(state.aiRunOrder);
      zhfRevealDisplayedResults({ fromSwitch: true });
      renderList();
      refreshContextUI();
    } catch (error) {
      console.warn("[zhihuan] apply display", error);
    }
    zhfRenderRail();
    zhfScanButtons();
  }

  function zhfRequestDisplay(id, opts = {}) {
    const key = routeVideoKey(id, 1);
    const wasOpen = zhfPanelIsOpen();
    zhfParkLiveSession();
    state.zhfDisplayKey = key;
    zhfApplyDisplay(key);
    if (!wasOpen && !opts.fromUrl) zhfOpenLikeCtrlB();
    else {
      const root = document.getElementById(PANEL_ID);
      if (root && state.open) {
        if (state.ui?.dock) state.ui.dockExpanded = true;
        if (typeof applyPanelGeometry === "function") applyPanelGeometry();
      }
      setWorkspace("ai", { silent: true });
    }
    setStatus(`知环显示：${(state.zhfCatalog || []).find((e) => e.id === id)?.title || id}`, "ok");
  }

  function zhfDiscoverRecord(meta, opts = {}) {
    zhfCatalogInit();
    const id = extractBvid(meta?.id) || String(meta?.id || "").trim();
    if (!id) return null;
    const prev = state.zhfCatalog.find((e) => e.id === id);
    const next = {
      id,
      key: routeVideoKey(id, 1),
      title: meta.title || prev?.title || id,
      author: meta.author || prev?.author || "",
      url: meta.url || prev?.url || "",
      kind: meta.kind || prev?.kind || "answer",
      status: prev?.status || "seen",
      seenAt: prev?.seenAt || Date.now(),
    };
    if (!prev) state.zhfCatalog.push(next);
    else Object.assign(prev, { title: next.title, author: next.author, url: next.url, kind: next.kind });
    if (state.zhfCatalog.length > 80) state.zhfCatalog = state.zhfCatalog.slice(-80);
    if (zhfSessionsHasResult(id)) {
      next.status = "done";
      if (prev) prev.status = "done";
    } else {
      const skey = routeVideoKey(id, 1);
      if (!(state.zhfSessionProbed instanceof Set)) state.zhfSessionProbed = new Set();
      if (!state.zhfSessionProbed.has(skey) && !state.zhfSessions.has(skey)) {
        state.zhfSessionProbed.add(skey);
        void zhfLoadSession(skey).then((loaded) => {
          if (!loaded || !zhfSessionsHasResult(id)) return;
          const hit = state.zhfCatalog.find((e) => e.id === id);
          if (hit && hit.status !== "running") hit.status = "done";
          state.zhfQueue = (state.zhfQueue || []).filter((qid) => qid !== id);
          zhfPatchRailEntry(id);
        });
      }
    }
    const canQueue = opts.enqueue
      && next.status !== "running"
      && next.status !== "done"
      && next.status !== "queued"
      && typeof enabledAiProfiles === "function"
      && enabledAiProfiles({ requireReady: true }).length;
    if (canQueue) {
      const entry = prev || next;
      entry.status = "queued";
      if (!state.zhfQueue.includes(id)) state.zhfQueue.push(id);
      zhfKickQueue();
    }
    if (prev) zhfPatchRailEntry(id);
    else zhfScheduleRail();
    return prev || next;
  }

  function zhfDiscoverCard(card) {
    if (!card) return;
    const packed = zhfPackCard(card);
    if (!packed?.bvid) return;
    card.dataset.zhfId = packed.bvid;
    const existing = (state.items || []).find((it) => it.bvid === packed.bvid);
    if (!existing) {
      state.items.push({
        ...packed,
        selected: false,
        error: "",
        sources: ["滚动发现"],
      });
    } else if (packed.data?.length && existing.subStatus !== "ok") {
      existing.data = packed.data;
      existing.cue_count = packed.cue_count;
      existing.subStatus = packed.subStatus;
      existing.title = packed.title || existing.title;
    }
    const firstPreview = !state.transcriptItem && packed.bvid;
    if (firstPreview) {
      rememberTranscriptItem(packed, { pin: true });
      zhfAdoptDisplayIfEmpty(packed.bvid);
    }
    zhfDiscoverRecord({
      id: packed.bvid,
      title: packed.title,
      author: packed.author,
      url: packed.url,
      kind: packed.zhfType || packed.part,
    }, { enqueue: !!state.autoAnalyzeEnabled });
    if (
      firstPreview
      && typeof currentAiWorkbenchStage === "function"
      && currentAiWorkbenchStage() === "preprocess"
      && typeof renderPreprocessCanvas === "function"
    ) {
      void renderPreprocessCanvas();
    }
  }

  async function zhfEnsureItemReady(id) {
    let item = (state.items || []).find((it) => it.bvid === id);
    if (item?.subStatus === "ok" && item.data?.length) return item;
    const packed = typeof zhfExtractById === "function" ? zhfExtractById(id) : null;
    if (packed?.cue_count) {
      if (item) Object.assign(item, packed, { selected: item.selected });
      else {
        item = { ...packed, selected: false, error: "", sources: ["滚动发现"] };
        state.items.push(item);
      }
      return item;
    }
    if (typeof fetchSubtitle === "function") {
      const result = await fetchSubtitle(id, 1);
      if (result?.status === "ok" && result.data?.length) {
        const next = {
          bvid: id,
          title: result.title || item?.title || id,
          author: result.author || item?.author || "",
          page: 1,
          data: result.data,
          cue_count: result.cue_count,
          subStatus: "ok",
          url: result.url || item?.url || "",
          selected: !!item?.selected,
          sources: Array.from(new Set([...(item?.sources || []), "队列抓取"])),
        };
        if (item) Object.assign(item, next);
        else {
          item = next;
          state.items.push(item);
        }
        return item;
      }
    }
    throw new Error("没有正文");
  }

  async function zhfWithAnalyzeLock(fn) {
    const prev = state.zhfAnalyzeTail || Promise.resolve();
    let unlock = () => {};
    const gate = new Promise((resolve) => { unlock = resolve; });
    state.zhfAnalyzeTail = prev.then(() => gate);
    await prev;
    state.zhfAnalyzeLocked = true;
    try {
      while (state.aiBusy || (typeof anyAiRunBusy === "function" && anyAiRunBusy())) {
        await new Promise((resolve) => setTimeout(resolve, 360));
      }
      return await fn();
    } finally {
      state.zhfAnalyzeLocked = false;
      unlock();
      if (state.zhfPendingDisplay) {
        const key = state.zhfPendingDisplay;
        state.zhfPendingDisplay = "";
        zhfApplyDisplay(key);
      }
    }
  }

  function zhfPipelineComplete() {
    const postOk = (state.aiRunOrder || []).some((runId) => {
      const run = state.aiRuns.get(runId);
      return !!run && (run.status === "done" || String(run.raw || "").trim().length > 0);
    });
    const preOk = !state.preprocessEnabled
      || !!(state.preprocessRun?.raw || state.aiSessionInput?.vars?.processedSubtitle);
    return postOk && preOk;
  }

  async function zhfRunFullPipeline(item) {
    if (!item) throw new Error("没有篇目");
    item.selected = true;
    item.page = item.page || 1;
    await zhfRunIsolatedPipeline(item);
    if (!zhfSessionsHasResult(item.bvid)) {
      throw new Error("预处理+后处理未跑完（检查处理方案里的 POST Prompt 与模型）");
    }
  }

  async function zhfRunQueueJob(id) {
    zhfCatalogInit();
    zhfAdoptDisplayIfEmpty(id);
    const entry = state.zhfCatalog.find((e) => e.id === id);
    if (entry) entry.status = "running";
    zhfRenderRail();
    try {
      const cached = await zhfLoadSession(routeVideoKey(id, 1));
      if (cached && zhfSessionsHasResult(id)) {
        if (entry) entry.status = "done";
        zhfRenderRail();
        return;
      }
      const item = await zhfEnsureItemReady(id);
      await zhfRunFullPipeline(item);
      if (entry) entry.status = zhfSessionsHasResult(id) ? "done" : "error";
    } catch (error) {
      if (entry) entry.status = "error";
      console.warn("[zhihuan] queue job", id, error);
    }
    zhfRenderRail();
  }

  function zhfSessionsHasResult(id) {
    const snap = state.zhfSessions.get(routeVideoKey(id, 1));
    if (!snap) return false;
    const runs = snap.aiRunOrder || [];
    return runs.some((runId) => {
      const run = snap.aiRuns instanceof Map ? snap.aiRuns.get(runId) : null;
      return !!run && (run.status === "done" || String(run.raw || "").trim().length > 0);
    });
  }

  function zhfEnqueueSeenPosts() {
    if (!state.autoAnalyzeEnabled) return;
    if (typeof enabledAiProfiles === "function" && !enabledAiProfiles({ requireReady: true }).length) return;
    zhfCatalogInit();
    for (const entry of state.zhfCatalog || []) {
      if (entry.status !== "seen") continue;
      if (zhfSessionsHasResult(entry.id)) {
        entry.status = "done";
        continue;
      }
      entry.status = "queued";
      if (!state.zhfQueue.includes(entry.id)) state.zhfQueue.push(entry.id);
    }
    zhfKickQueue();
  }

  function zhfKickQueue() {
    zhfCatalogInit();
    const limit = zhfQueueLimit();
    const inflight = Number(state.zhfInflight) || 0;
    const slots = Math.max(0, limit - inflight);
    if (!slots || !state.zhfQueue.length) return;
    const take = state.zhfQueue.splice(0, slots);
    state.zhfInflight = inflight + take.length;
    take.forEach((id) => {
      void zhfRunQueueJob(id).finally(() => {
        state.zhfInflight = Math.max(0, (Number(state.zhfInflight) || 1) - 1);
        zhfKickQueue();
      });
    });
  }

  function zhfRailStatus(entry) {
    const status = typeof entry === "string" ? entry : entry?.status;
    const stage = typeof entry === "object" ? String(entry?.stageText || "") : "";
    if (zhfIsCurrentEntry(entry?.id) && status === "running") return stage || "正在看 · 处理中";
    if (zhfIsCurrentEntry(entry?.id) && status === "done") return "正在看";
    if (status === "queued") return "排队";
    if (status === "running") return stage || "处理中";
    if (status === "done") return "已完成";
    if (status === "error") return "失败";
    return "已发现";
  }

  function zhfStageStep(entry) {
    const status = entry?.status;
    const stage = String(entry?.stage || "");
    if (status === "error") return -1;
    if (status === "done" || stage === "done") return 3;
    if (stage === "postprocess") return 3;
    if (stage === "preprocess" || stage === "preprocess-cache" || stage === "raw-ready") return 2;
    if (status === "running" || stage === "capture") return 1;
    if (status === "queued") return 0;
    return 0;
  }

  function zhfStageDotsHtml(entry) {
    if (!entry || entry.status === "seen") return "";
    const step = zhfStageStep(entry);
    return `<span class="zhf-rail-steps" aria-hidden="true">${[1, 2, 3].map((n) => {
      const cls = step < 0 && n === 1 ? "is-err" : n < step ? "is-done" : n === step ? "is-on" : "";
      return `<i class="${cls}"></i>`;
    }).join("")}</span>`;
  }

  function zhfEnsureRail() {
    let rail = document.getElementById("zhf-catalog-rail");
    if (rail) return rail;
    rail = document.createElement("aside");
    rail.id = "zhf-catalog-rail";
    rail.setAttribute("aria-label", "知环发现目录");
    document.documentElement.appendChild(rail);
    rail.addEventListener("click", (event) => {
      const toggle = event.target.closest?.("[data-zhf-rail-toggle]");
      if (toggle) {
        rail.classList.toggle("is-collapsed");
        return;
      }
      const jump = event.target.closest?.("[data-zhf-jump]");
      if (jump) {
        event.preventDefault();
        zhfJumpToPost(jump.dataset.zhfJump);
        return;
      }
      const show = event.target.closest?.("[data-zhf-show]");
      if (show) {
        event.preventDefault();
        zhfRequestDisplay(show.dataset.zhfShow);
      }
    });
    return rail;
  }

  function zhfScheduleRail() {
    if (state.zhfRailTimer) return;
    state.zhfRailTimer = window.setTimeout(() => {
      state.zhfRailTimer = 0;
      zhfRenderRail();
    }, 90);
  }

  function zhfPatchRailEntry(id) {
    const rail = document.getElementById("zhf-catalog-rail");
    const list = rail?.querySelector(".zhf-rail-list");
    if (!rail || !list) {
      zhfScheduleRail();
      return;
    }
    const entry = (state.zhfCatalog || []).find((e) => e.id === id);
    if (!entry) return;
    const esc = typeof CSS !== "undefined" && CSS.escape ? CSS.escape(id) : String(id).replace(/"/g, "");
    const main = list.querySelector(`[data-zhf-show="${esc}"]`);
    const li = main?.closest?.(".zhf-rail-item");
    if (!li) {
      zhfScheduleRail();
      return;
    }
    const on = zhfIsCurrentEntry(entry.id);
    li.classList.toggle("is-active", on);
    li.dataset.status = entry.status || "";
    if (main) main.setAttribute("aria-pressed", on ? "true" : "false");
    const meta = li.querySelector(".zhf-rail-meta");
    if (meta) meta.textContent = zhfRailStatus(entry);
    const steps = li.querySelector(".zhf-rail-steps");
    const nextSteps = zhfStageDotsHtml(entry);
    if (steps && nextSteps) steps.outerHTML = nextSteps;
    else if (!steps && nextSteps && main) {
      const title = main.querySelector(".zhf-rail-title");
      if (title) title.insertAdjacentHTML("afterend", nextSteps);
    }
    const foot = rail.querySelector(".zhf-rail-foot span");
    const meter = rail.querySelector(".zhf-rail-meter b");
    const inflight = Number(state.zhfInflight) || 0;
    const waiting = (state.zhfQueue || []).length;
    if (foot) {
      foot.textContent = inflight
        ? (waiting ? `${inflight} 篇进行中 · ${waiting} 篇等候` : `${inflight} 篇进行中`)
        : (waiting ? `${waiting} 篇等候开始` : "空闲");
    }
    if (meter) meter.style.width = `${Math.round((Math.min(inflight, zhfQueueLimit()) / Math.max(1, zhfQueueLimit())) * 100)}%`;
  }

  function zhfJumpToPost(id) {
    const el = document.querySelector(`[data-zhf-id="${id}"]`)
      || [...document.querySelectorAll(".AnswerItem, .ArticleItem, .PinItem")].find((card) => {
        try { return zhfPackCard(card).bvid === id; } catch { return false; }
      });
    if (!el) return;
    el.setAttribute("data-zhf-id", id);
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    el.classList.add("zhf-card-flash");
    window.setTimeout(() => el.classList.remove("zhf-card-flash"), 1400);
  }

  function zhfRenderRail() {
    zhfCatalogInit();
    const rail = zhfEnsureRail();
    const collapsed = rail.classList.contains("is-collapsed");
    const keepY = rail.querySelector(".zhf-rail-body")?.scrollTop || 0;
    const list = state.zhfCatalog || [];
    const inflight = Number(state.zhfInflight) || 0;
    const limit = zhfQueueLimit();
    const waiting = (state.zhfQueue || []).length;
    const meter = Math.round((Math.min(inflight, limit) / Math.max(1, limit)) * 100);
    const foot = inflight
      ? (waiting ? `${inflight} 篇进行中 · ${waiting} 篇等候` : `${inflight} 篇进行中`)
      : (waiting ? `${waiting} 篇等候开始` : "空闲");
    rail.classList.toggle("is-collapsed", collapsed);
    rail.innerHTML = `
      <button type="button" class="zhf-rail-toggle" data-zhf-rail-toggle aria-expanded="${collapsed ? "false" : "true"}">${collapsed ? `知环 · ${list.length}` : "收起"}</button>
      <div class="zhf-rail-body">
        <div class="zhf-rail-head"><strong>阅读队列</strong><span>点标题在知环打开 · 定位回到帖子</span></div>
        <ol class="zhf-rail-list">
          ${list.map((entry) => {
            const on = zhfIsCurrentEntry(entry.id);
            return `<li class="zhf-rail-item ${on ? "is-active" : ""}" data-status="${zhfEscape(entry.status)}">
              <button type="button" class="zhf-rail-main" data-zhf-show="${zhfEscape(entry.id)}" aria-pressed="${on ? "true" : "false"}">
                <span class="zhf-rail-title">${zhfEscape(entry.title)}</span>
                ${zhfStageDotsHtml(entry)}
                <span class="zhf-rail-meta">${zhfEscape(zhfRailStatus(entry))}</span>
              </button>
              <button type="button" class="zhf-rail-jump" data-zhf-jump="${zhfEscape(entry.id)}" title="定位到页面上的这篇">定位</button>
            </li>`;
          }).join("") || '<li class="zhf-rail-empty">向下滚动，篇目会留在这里</li>'}
        </ol>
        <div class="zhf-rail-foot">
          <span>${zhfEscape(foot)}</span>
          <span class="zhf-rail-meter" aria-hidden="true"><b style="width:${meter}%"></b></span>
        </div>
      </div>
    `;
    const body = rail.querySelector(".zhf-rail-body");
    if (body) body.scrollTop = keepY;
  }

  function zhfWatchDiscover() {
    if (state.zhfDiscoverBound) return;
    state.zhfDiscoverBound = true;
    const scan = () => {
      (typeof zhfCards === "function" ? zhfCards() : []).forEach((card) => {
        if (card.dataset.zhfObserved) return;
        card.dataset.zhfObserved = "1";
        if (state.zhfDiscoverIo) state.zhfDiscoverIo.observe(card);
        else zhfDiscoverCard(card);
      });
    };
    if (typeof IntersectionObserver === "function") {
      state.zhfDiscoverIo = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) zhfDiscoverCard(entry.target);
        });
      }, { root: null, rootMargin: "120px 0px", threshold: 0.12 });
    }
    scan();
    let scanTimer = 0;
    new MutationObserver(() => {
      if (scanTimer) return;
      scanTimer = window.setTimeout(() => {
        scanTimer = 0;
        scan();
      }, 200);
    }).observe(document.documentElement, { childList: true, subtree: true });
    zhfScheduleRail();
  }

  function abortAiForAutoNavigation() {
    // 滚动换帖不得拆掉上一篇的生成结果。结果按篇存在 zhfSessions。
    zhfParkLiveSession();
  }

  function zhfWrapQuietUi() {
    if (state.zhfQuietWrapped) return;
    state.zhfQuietWrapped = true;
    const hush = (orig) => function zhfQuietWrap() {
      if (state.zhfMuteUi) return;
      return orig.apply(this, arguments);
    };
    // 后台篇在跑时绝不能静音结果页签。切 Mermaid / HTML / 模型必须始终可画。
    if (typeof setStatus === "function") setStatus = hush(setStatus);
  }

  function zhfGuardPreprocessCanvas() {
    if (state.zhfPreprocessCanvasWrapped) return;
    if (typeof renderPreprocessCanvas !== "function") return;
    state.zhfPreprocessCanvasWrapped = true;
    const orig = renderPreprocessCanvas;
    renderPreprocessCanvas = async function renderPreprocessCanvasGuarded() {
      if (typeof currentAiWorkbenchStage === "function"
        && currentAiWorkbenchStage() === "postprocess"
        && !state.aiViewingPreprocess) {
        return;
      }
      const epoch = state.renderEpoch;
      try {
        return await orig.apply(this, arguments);
      } finally {
        state.renderEpoch = epoch;
      }
    };
  }

  function zhfWrapFlowDrawerScroll() {
    if (state.zhfFlowDrawerWrapped) return;
    if (typeof renderAiFlowDrawer !== "function") return;
    state.zhfFlowDrawerWrapped = true;
    const painted = renderAiFlowDrawer;
    renderAiFlowDrawer = function renderAiFlowDrawerWrapped() {
      const host = document.getElementById(PANEL_ID)?.querySelector('[data-role="ai-flow-drawer"]');
      const body = host?.querySelector(".bsb-drawer-body");
      const active = typeof document !== "undefined" ? document.activeElement : null;
      const esc = (value) => (typeof CSS !== "undefined" && CSS.escape ? CSS.escape(String(value || "")) : String(value || ""));
      const keep = {
        body: body ? body.scrollTop : 0,
        host: host ? host.scrollTop : 0,
        pageX: window.scrollX,
        pageY: window.scrollY,
        taskId: active?.closest?.("[data-flow-task-id]")?.dataset?.flowTaskId || "",
        addId: active?.getAttribute?.("data-flow-task-model-add") || "",
        removeId: active?.getAttribute?.("data-flow-task-model-remove") || "",
      };
      painted();
      const nextHost = document.getElementById(PANEL_ID)?.querySelector('[data-role="ai-flow-drawer"]');
      const nextBody = nextHost?.querySelector(".bsb-drawer-body");
      if (nextBody) nextBody.scrollTop = keep.body;
      if (nextHost) nextHost.scrollTop = keep.host;
      window.scrollTo(keep.pageX, keep.pageY);
      if (!keep.taskId || !nextHost) return;
      const card = nextHost.querySelector(`[data-flow-task-id="${esc(keep.taskId)}"]`);
      const focus =
        (keep.addId && card?.querySelector(`[data-flow-task-model-add="${esc(keep.addId)}"]`))
        || (keep.removeId && card?.querySelector(`[data-flow-task-model-remove="${esc(keep.removeId)}"]`))
        || card;
      focus?.focus?.({ preventScroll: true });
    };
  }

  function zhfBindPostprocessWheel() {
    const root = typeof ensurePanel === "function" ? ensurePanel() : document.getElementById(PANEL_ID);
    if (!root || root.dataset.zhfWheel === "1") return;
    root.dataset.zhfWheel = "1";
    root.addEventListener("wheel", (event) => {
      if (event.ctrlKey || event.metaKey) return;
      const md = root.querySelector('[data-role="ai-md"]');
      if (!md || !md.contains(event.target)) return;
      const trap = event.target.closest?.(".bsb-mermaid-viewport, .bsb-mermaid-card, .zhf-mmd, .zhf-mmd-src, .zhf-folio, .bsb-folio, .bsb-folio-frame, .bsb-folio-toc, pre");
      if (!trap || trap === md) return;
      const xHost = trap.classList.contains("bsb-mermaid-card")
        ? (trap.querySelector(".bsb-mermaid-viewport") || trap)
        : trap;
      const wantX = event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY);
      const dx = event.shiftKey && !event.deltaX ? event.deltaY : event.deltaX;
      const canX = xHost.scrollWidth - xHost.clientWidth > 4;
      if (wantX && canX) {
        const atLeft = xHost.scrollLeft <= 0;
        const atRight = xHost.scrollLeft + xHost.clientWidth >= xHost.scrollWidth - 2;
        if ((dx < 0 && !atLeft) || (dx > 0 && !atRight)) {
          xHost.scrollLeft += dx;
          event.preventDefault();
          return;
        }
        if (event.shiftKey) {
          event.preventDefault();
          return;
        }
      }
      const canY = trap.scrollHeight - trap.clientHeight > 4;
      const atTop = trap.scrollTop <= 0;
      const atBot = trap.scrollTop + trap.clientHeight >= trap.scrollHeight - 2;
      if (canY && ((event.deltaY < 0 && !atTop) || (event.deltaY > 0 && !atBot))) return;
      md.scrollTop += event.deltaY;
      event.preventDefault();
    }, { passive: false, capture: true });
  }

  function zhfAfterBoot() {
    if (state.ui && Number(state.ui.noteFont) === 17) {
      state.ui.noteFont = 14;
      if (typeof applyPanelGeometry === "function") applyPanelGeometry();
      if (typeof saveUiGeom === "function") saveUiGeom();
    }
    if (Number(state.preprocessConcurrency) === 6) {
      state.preprocessConcurrency = 10;
      if (typeof saveBoundedNumberSetting === "function") {
        saveBoundedNumberSetting(PREPROCESS_CONCURRENCY_STORE_KEY, 10, 10, 1, 10);
      }
    }
    zhfWrapQuietUi();
    zhfGuardPreprocessCanvas();
    zhfWrapFlowDrawerScroll();
    zhfCatalogInit();
    zhfPinItemId(zhfResolveItemId() || zhfStripPage(lastRouteVideoKey));
    const root = typeof ensurePanel === "function" ? ensurePanel() : document.getElementById(PANEL_ID);
    GM_addStyle(`
      .${ZHF_BTN}{margin-left:10px;border:0;background:none;color:#a99df7;cursor:pointer;font-size:13px;font-weight:650;letter-spacing:.01em}
      .${ZHF_BTN}:hover{color:#cba6f7}
      .${ZHF_BTN}.is-on{color:#a6e3a1}
      #${PANEL_ID} .zhf-panes{flex:1;min-height:0;overflow:auto}
      #${PANEL_ID} .zhf-pane{display:none;padding:8px 4px 40px}
      #${PANEL_ID} .zhf-pane.is-active{display:block}
      #${PANEL_ID} .zhf-stream{margin:0;white-space:pre-wrap;word-break:break-word;font:inherit;line-height:1.65;background:transparent;border:0;color:inherit}
      #${PANEL_ID} .zhf-doc-title{margin:0 0 .8em;font-size:1.35em;line-height:1.3}
      #${PANEL_ID} .zhf-section{margin:0 0 1.6em}
      #${PANEL_ID} .zhf-section h2{margin:0 0 .55em;font-size:1.08em}
      #${PANEL_ID} .zhf-prose{margin:0 0 .75em;white-space:pre-wrap;color:var(--ctp-subtext1)}
      #${PANEL_ID} .zhf-mmd-bar{display:flex;justify-content:flex-end;margin:0 0 8px}
      #${PANEL_ID} .zhf-mmd-src{margin:0;padding:12px 14px;border-radius:10px;overflow:auto;background:var(--ctp-crust);white-space:pre-wrap;font-size:12px;line-height:1.5}
      #${PANEL_ID} .zhf-mmd-err{margin:8px 0 0;color:var(--ctp-peach);font-size:12px}
      #${PANEL_ID} .zhf-mmd-svg svg{max-width:100%;height:auto}
      #${PANEL_ID} .zhf-folio{max-width:40rem;margin:0 auto;line-height:1.72}
      #${PANEL_ID} .zhf-folio h1{margin:0 0 .5em;font-size:1.6em}
      #${PANEL_ID} .zhf-folio h2{margin:1.2em 0 .5em;font-size:1.15em}
      #${PANEL_ID} .zhf-folio p{margin:0 0 .85em}
      #${PANEL_ID} .zhf-folio aside{margin:1em 0;padding:.7em 1em;border-left:2px solid var(--ctp-lavender);border-radius:0 10px 10px 0;background:color-mix(in srgb,var(--ctp-surface0) 42%,transparent)}
      #${PANEL_ID} .zhf-pane:has(.bsb-folio-shell){padding:0 0 28px}
      #${PANEL_ID} .zhf-pane .bsb-folio-shell{width:100%}
      #${PANEL_ID} .zhf-pane .bsb-toc{margin:0 8px 12px}
      #${PANEL_ID} .bsb-ai-md{display:block!important}
      #${PANEL_ID} .zhf-panes{overflow:visible!important;flex:none!important;min-height:0}
      #${PANEL_ID} .zhf-pane{overflow:visible}
      #${PANEL_ID} .bsb-empty .zhf-rail-steps{display:flex;gap:4px;justify-content:center;margin-top:14px}
      #${PANEL_ID} .bsb-empty .zhf-rail-steps i{display:block;width:24px;height:3px;border-radius:99px;background:var(--ctp-surface1)}
      #${PANEL_ID} .bsb-empty .zhf-rail-steps i.is-done{background:var(--ctp-blue)}
      #${PANEL_ID} .bsb-empty .zhf-rail-steps i.is-on{background:var(--ctp-mauve)}
      #${PANEL_ID} .bsb-knowledge-question-card{margin-left:auto;max-width:min(36rem,94%);padding:12px 16px 13px 14px}
      #${PANEL_ID} .bsb-knowledge-question-card::before{inset:9px 0 9px auto;border-radius:999px 0 0 999px}
      #${PANEL_ID} .bsb-knowledge-question h3{font-size:14px;line-height:1.5}
      #${PANEL_ID} .bsb-knowledge-composer{display:flex;justify-content:flex-end}
      #${PANEL_ID} .bsb-knowledge-composer-box,#${PANEL_ID} .bsb-knowledge-reader .bsb-knowledge-composer-box{width:min(36rem,100%);max-width:min(36rem,100%);margin-left:auto;margin-right:0}
      #${PANEL_ID} .bsb-knowledge-composer textarea{font-size:14px;line-height:1.5}
      #${PANEL_ID} .bsb-studio-composer{width:min(40rem,100%);margin-left:auto}
      #${PANEL_ID} .bsb-studio-composer textarea{font-size:14px;line-height:1.5}
      #${PANEL_ID} .bsb-studio-msg.user .bsb-studio-bubble{font-size:14px;line-height:1.55}
      #${PANEL_ID} .bsb-studio-msg.assistant{width:100%;max-width:none;justify-self:stretch}
      #${PANEL_ID} .bsb-studio-msg.assistant .bsb-studio-bubble,#${PANEL_ID} .bsb-studio-answer{padding:0;background:transparent;border:0;box-shadow:none;font-size:14px;line-height:1.65}
      #${PANEL_ID} .bsb-studio-answer .bsb-preprocess-reading{margin:0}
      #${PANEL_ID} .bsb-studio-answer [data-studio-stream]{white-space:pre-wrap}
      #${PANEL_ID} .bsb-studio-slash{left:auto;right:10px;width:min(40rem,calc(100% - 20px))}
      #${PANEL_ID} .bsb-selection-toolbar{font-size:14px}
      #${PANEL_ID} .bsb-mermaid-viewport{max-height:none!important;overflow-x:auto!important;overflow-y:visible!important;overscroll-behavior:auto!important}
      #${PANEL_ID} .zhf-mmd-src{overflow:visible!important;max-height:none}
      #zhf-catalog-rail{position:fixed;right:16px;top:96px;z-index:99980;width:272px;max-height:min(72vh,680px);display:flex;flex-direction:column;background:color-mix(in srgb,#1e1e2e 90%,transparent);color:#cdd6f4;border:1px solid #313244;border-radius:16px;box-shadow:0 18px 50px #11111b73;font:12px/1.45 Inter,"PingFang SC","Microsoft YaHei",sans-serif;backdrop-filter:blur(16px) saturate(1.2)}
      #zhf-catalog-rail.is-collapsed{width:auto;max-height:none;border-radius:999px}
      #zhf-catalog-rail.is-collapsed .zhf-rail-body{display:none}
      #zhf-catalog-rail .zhf-rail-toggle{border:0;background:transparent;color:#cdd6f4;padding:10px 14px;border-radius:16px 16px 0 0;cursor:pointer;font-weight:650;text-align:left}
      #zhf-catalog-rail.is-collapsed .zhf-rail-toggle{border-radius:999px;padding:8px 14px;background:#313244}
      #zhf-catalog-rail .zhf-rail-toggle:hover{color:#cba6f7}
      #zhf-catalog-rail .zhf-rail-body{overflow:auto;padding:0 10px 12px}
      #zhf-catalog-rail .zhf-rail-head{margin:0 4px 10px}
      #zhf-catalog-rail .zhf-rail-head strong{display:block;font-size:13px;letter-spacing:.01em}
      #zhf-catalog-rail .zhf-rail-head span{color:#7f849c;font-size:11px}
      #zhf-catalog-rail .zhf-rail-list{list-style:none;margin:0;padding:0}
      #zhf-catalog-rail .zhf-rail-item{display:grid;grid-template-columns:1fr auto;gap:6px 8px;padding:9px 8px;border-radius:12px}
      #zhf-catalog-rail .zhf-rail-item + .zhf-rail-item{margin-top:2px}
      #zhf-catalog-rail .zhf-rail-item.is-active{background:color-mix(in srgb,#cba6f7 12%,#313244);box-shadow:inset 3px 0 0 #cba6f7}
      #zhf-catalog-rail .zhf-rail-main{grid-column:1;border:0;background:none;color:inherit;text-align:left;padding:0;cursor:pointer;min-width:0}
      #zhf-catalog-rail .zhf-rail-title{display:block;color:#cdd6f4;font-weight:650;line-height:1.4}
      #zhf-catalog-rail .zhf-rail-main:hover .zhf-rail-title{color:#cba6f7}
      #zhf-catalog-rail .zhf-rail-meta{display:block;margin-top:4px;color:#7f849c;font-size:11px}
      #zhf-catalog-rail .zhf-rail-steps{display:flex;gap:4px;margin-top:7px}
      #zhf-catalog-rail .zhf-rail-steps i{display:block;width:20px;height:3px;border-radius:99px;background:#45475a}
      #zhf-catalog-rail .zhf-rail-steps i.is-done{background:#89b4fa}
      #zhf-catalog-rail .zhf-rail-steps i.is-on{background:#cba6f7}
      #zhf-catalog-rail .zhf-rail-steps i.is-err{background:#f38ba8}
      #zhf-catalog-rail .zhf-rail-item[data-status="done"] .zhf-rail-steps i{background:#a6e3a1}
      #zhf-catalog-rail .zhf-rail-jump{align-self:start;border:0;background:transparent;color:#6c7086;border-radius:8px;padding:3px 7px;cursor:pointer;font-size:11px}
      #zhf-catalog-rail .zhf-rail-jump:hover{color:#cba6f7;background:#313244}
      #zhf-catalog-rail .zhf-rail-empty{padding:12px 6px;color:#6c7086}
      #zhf-catalog-rail .zhf-rail-foot{display:grid;gap:6px;margin:10px 4px 0;color:#7f849c;font-size:11px}
      #zhf-catalog-rail .zhf-rail-meter{display:block;height:3px;border-radius:99px;background:#313244;overflow:hidden}
      #zhf-catalog-rail .zhf-rail-meter b{display:block;height:100%;background:#cba6f7;border-radius:99px}
      .zhf-card-flash{outline:2px solid #cba6f7;outline-offset:4px;border-radius:8px}
    `);
    if (root && !root.dataset.zhfModelAutosave) {
      root.dataset.zhfModelAutosave = "1";
      const persistLlm = (typeof debounce === "function" ? debounce : (fn) => fn)(() => {
        try {
          saveAiProfilesFromForm();
        } catch (error) {
          console.warn("[zhihuan] autosave llm", error);
        }
      }, 240);
      root.addEventListener("input", (event) => {
        if (event.isComposing) return;
        if (event.target?.closest?.("[data-ai-field]")) persistLlm();
      });
      root.addEventListener("compositionend", (event) => {
        if (event.target?.closest?.("[data-ai-field]")) persistLlm();
      });
      root.addEventListener("change", (event) => {
        if (event.target?.closest?.("[data-ai-field]")) persistLlm();
      });
    }
    document.addEventListener("click", (event) => {
      const retry = event.target?.closest?.("[data-zhf-mmd-retry]");
      if (!retry) return;
      const pane = retry.closest("[data-zhf-pane]");
      if (!pane || !document.getElementById(PANEL_ID)?.contains(pane)) return;
      event.preventDefault();
      event.stopPropagation();
      const run = state.aiRuns.get(pane.dataset.zhfRun) || (typeof getActiveAiRun === "function" ? getActiveAiRun() : null);
      pane.dataset.hydrated = "0";
      void zhfHydrateMermaidPane(pane, run);
    }, true);
    zhfScanButtons();
    new MutationObserver(zhfScanButtons).observe(document.documentElement, { childList: true, subtree: true });
    zhfBindPostprocessWheel();
    zhfWatchDiscover();
    setTimeout(() => { zhfEnqueueSeenPosts(); }, 400);
    setTimeout(() => { void zhfResumePeopleCrawl(); }, 900);
  }
