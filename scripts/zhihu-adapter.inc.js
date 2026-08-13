  // ═══════════════════════════════════════════════════════════════════════════
  // 知环 adapter — 整份保留 Bili SubBatch 6.8.1 产品体，只换采集与路由。
  // 内部仍用 item.bvid 当主键（值是 answer_ / article_ / pin_），字幕 cue 由段落充当。
  // 后声明覆盖同名 function（IIFE 内后写胜出）。
  // ═══════════════════════════════════════════════════════════════════════════

  const ZHF_BTN = "zhf-item-btn";
  const ZHF_CRAWL_KEY = "zhihuan.crawl";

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

  function zhfPackCard(item) {
    zhfExpand(item);
    const type = zhfItemType(item);
    const url = zhfUrlOf(item);
    const id = extractBvid(url) || `${type}_${Date.now()}`;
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
    zhfExpand(document);
    for (const card of zhfCards()) {
      const packed = zhfPackCard(card);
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
    const fromUrl = extractBvid(location.href);
    if (fromUrl) return fromUrl;
    const ctx = detectContext(location.href);
    if (ctx?.bvid) return String(ctx.bvid);
    const expanded = document.querySelector(
      ".AnswerItem .RichContent:not(.is-collapsed), .AnswerItem.is-expanded, .ArticleItem .RichContent:not(.is-collapsed)",
    );
    const card = expanded?.closest?.(".AnswerItem, .ArticleItem, .PinItem, .ContentItem")
      || document.querySelector(".AnswerItem, .ArticleItem, .PinItem");
    if (card) {
      const packed = zhfPackCard(card);
      if (packed.bvid) return packed.bvid;
    }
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
    return currentRouteVideoRef()?.key || "";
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
    const nextRef = currentRouteVideoRef();
    let nextVideoKey = nextRef?.key || "";
    const hrefChanged = href !== lastHref;
    if (!nextVideoKey && lastRouteVideoKey) nextVideoKey = lastRouteVideoKey;
    const videoChanged = !!nextVideoKey && nextVideoKey !== lastRouteVideoKey;
    if (!hrefChanged && !videoChanged) return;
    lastHref = href;
    if (videoChanged) {
      persistStudioChat(lastRouteVideoKey || zhfSessionRouteKey());
      lastRouteVideoKey = nextVideoKey;
      state.autoCaptureAbortController?.abort();
      clearTimeout(state.autoAnalyzeTimer);
      state.autoAnalyzePendingKey = "";
      state.autoAnalyzeKey = "";
      abortAiForAutoNavigation(nextVideoKey);
      state.transcriptVideoAbort?.abort();
      state.transcriptSwitchAbort?.abort();
      state.transcriptActiveCueIndex = -1;
      state.transcriptQuery = "";
      state.transcriptFilteredIndexes = null;
      state.transcriptItemKey = nextVideoKey;
      state.transcriptItem = (state.items || []).find((it) => routeVideoKey(it.bvid, it.page || 1) === nextVideoKey) || null;
      const transcriptSearch = document.getElementById(PANEL_ID)?.querySelector('[data-role="transcript-search"]');
      if (transcriptSearch) transcriptSearch.value = "";
      refreshContextUI();
      renderTranscriptPanel();
      if (nextVideoKey) scheduleAutoCapture("route-change");
      return;
    }
    refreshContextUI();
  }

  async function setAiWorkbenchStage(stage, opts = {}) {
    const prev = currentAiWorkbenchStage();
    const next = stage === "postprocess" ? "postprocess" : stage === "chat" ? "chat" : "preprocess";
    if (prev === "chat" && next !== "chat") persistStudioChat();
    if (state.ui) state.ui.aiStage = next;
    applyAiWorkbenchStageUi();
    if (!opts.silent) saveUiGeom();
    if (opts.render === false) return;
    if (next === "preprocess") await renderPreprocessCanvas();
    else if (next === "chat") {
      loadStudioChat();
      renderStudioCanvas();
    } else await renderPostprocessCanvas();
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

  function zhfAfterBoot() {
    GM_addStyle(`.${ZHF_BTN}{margin-left:10px;border:0;background:none;color:#a99df7;cursor:pointer;font-size:14px;font-weight:650}.${ZHF_BTN}:hover{color:#c4b5fd}`);
    zhfScanButtons();
    new MutationObserver(zhfScanButtons).observe(document.documentElement, { childList: true, subtree: true });
    setTimeout(() => { void zhfResumePeopleCrawl(); }, 900);
  }
