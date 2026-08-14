import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { extractMaintainedBody } from "../../scripts/userscript-build-utils";
import {
  extractFunctionSource,
  legacyFunction,
  legacySource,
  sourceFunction,
} from "./legacy-harness";

type UnknownFunction = (...args: any[]) => any;

const maintainedSource = extractMaintainedBody(
  readFileSync(
    fileURLToPath(new URL("../../dist/userscript/loop-zhihu-flow.user.js", import.meta.url)),
    "utf8",
  ),
);

function functionNames(source: string): Set<string> {
  return new Set(
    [...source.matchAll(/\b(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/g)]
      .map((match) => match[1])
      .filter((name): name is string => Boolean(name)),
  );
}

describe("Maintained full-feature compatibility source", () => {
  it("retains every named function from the frozen external baseline", () => {
    const baselineNames = functionNames(legacySource);
    const maintainedNames = functionNames(maintainedSource);
    const missing = [...baselineNames].filter((name) => !maintainedNames.has(name));

    expect(baselineNames.size).toBeGreaterThan(250);
    expect(missing).toEqual([]);
    expect(maintainedSource).toContain("function boot()");
    expect(maintainedSource).toContain("scheduleAutoCapture(\"initial\", 180)");
  });

  it("embeds the Zhihu adapter that overrides capture/routing", () => {
    expect(maintainedSource).toContain("function zhfAfterBoot(");
    expect(maintainedSource).toContain("zhuanlan.zhihu.com");
    expect(maintainedSource).toContain("answer_");
    expect(maintainedSource).toContain("function zhfPackCard(");
    expect(maintainedSource).toContain("function zhfShouldAbortForHref(");
    expect(maintainedSource).toContain("function zhfPostprocessKind(");
    expect(maintainedSource).toContain("function resetAiCanvasRender(");
    expect(maintainedSource).toContain("URL 丢掉 /answer/id");
    expect(maintainedSource).toContain("zhfPaintToken");
    expect(maintainedSource).toContain("builtin-html-reading-folio");
    expect(maintainedSource).toContain('data-role="zhf-panes"');
    expect(maintainedSource).toContain("function zhfSelectRun(");
    expect(maintainedSource).toContain("function zhfShowPane(");
    expect(maintainedSource).toContain("timeout \" + src");
    expect(maintainedSource).toContain("切标签绝不能 bump 全局 renderEpoch");
    expect(maintainedSource).toContain("function zhfGmFetchText(");
    expect(maintainedSource).toContain("function zhfEvalLibrary(");
    expect(maintainedSource).toContain("function zhfInitMermaid(");
    expect(maintainedSource).toContain("function zhfStorageKeys(");
    expect(maintainedSource).toContain("zhfModelAutosave");
    expect(maintainedSource).toContain("function zhfWrapFlowDrawerScroll(");
    expect(maintainedSource).toContain("preventScroll: true");
    expect(maintainedSource).toContain("function zhfWatchDiscover(");
    expect(maintainedSource).toContain("zhf-catalog-rail");
    expect(maintainedSource).toContain("知环显示");
    expect(maintainedSource).toContain("function zhfOpenLikeCtrlB(");
    expect(maintainedSource).toContain("function zhfRunFullPipeline(");
    expect(maintainedSource).toContain("function zhfIsCurrentEntry(");
    expect(maintainedSource).toContain("is-on");
    expect(maintainedSource).toContain("function zhfBindPostprocessWheel(");
    expect(maintainedSource).toContain("xHost.scrollLeft += dx");
    expect(maintainedSource).toContain("function runAiPostprocessRuns(");
    expect(maintainedSource).toContain("function zhfPostprocessRank(");
    expect(maintainedSource).toContain("function zhfAcquireSlot(");
    expect(maintainedSource).toContain("function zhfRunIsolatedPipeline(");
    expect(maintainedSource).toContain("阅读队列");
    expect(maintainedSource).toContain("Mermaid 与 HTML 同时生成");
    expect(maintainedSource).toContain("function zhfSetJobProgress(");
    expect(maintainedSource).toContain("function zhfAdoptDisplayIfEmpty(");
    expect(maintainedSource).toContain("function zhfHydrateDisplayedSession(");
    expect(maintainedSource).toContain("function zhfEnqueueSeenPosts(");
    expect(maintainedSource).toContain("function zhfPackCard(");
    expect(maintainedSource).toContain("{ light:");
    expect(maintainedSource).toContain("function zhfPatchRailEntry(");
    expect(maintainedSource).toContain("function zhfScheduleRail(");
    expect(maintainedSource).toContain("bsb-knowledge-question-card::before{inset:9px 0 9px auto");
    expect(maintainedSource).toContain("bsb-studio-answer");
    expect(maintainedSource).toContain("renderKnowledgeAnswerCards(source)");
    expect(maintainedSource).toContain("runtime.zhfSilent = true");
    expect(maintainedSource).toContain("function zhfStreamBelongsHere(");
    expect(maintainedSource).toContain("function zhfPersistSession(");
    expect(maintainedSource).toContain("预处理 · ");
    expect(maintainedSource).toContain("function currentInputPreviewText(");
    expect(maintainedSource).not.toContain("renderPreprocessCanvas = hush(renderPreprocessCanvas)");
    expect(maintainedSource).not.toContain("renderAiResultTabs = hush(renderAiResultTabs)");
    expect(maintainedSource).toContain("function zhfRevealDisplayedResults(");
    expect(maintainedSource).toContain("function zhfGuardPreprocessCanvas(");
    expect(maintainedSource).toContain("function zhfStageDotsHtml(");
    expect(maintainedSource).toContain("zhf-rail-steps");
    expect(maintainedSource).toContain("function zhfPersistSession(");
    expect(maintainedSource).toContain("zhf-session:");
    expect(maintainedSource).toContain("function zhfMountBilibiliMarkdown(");
    expect(maintainedSource).toContain("function zhfScheduleMermaid(");
    expect(maintainedSource).toContain("mountHtmlFolio(pane");
    expect(maintainedSource).toContain("await renderPreprocessCanvas()");
    expect(maintainedSource).toContain("function selectPreprocessResult(");
  });

  it("adapter only aborts AI when the URL names a different item", () => {
    const extractBvid = (href: string) => {
      const answer = String(href).match(/\/answer\/(\d+)/);
      if (answer) return `answer_${answer[1]}`;
      const article = String(href).match(/\/p\/(\d+)/);
      return article ? `article_${article[1]}` : "";
    };
    const routeVideoKey = (id: string, page: number) =>
      `${id}:P${Math.max(1, Number(page) || 1)}`;
    const abort = sourceFunction<(
      prevHref: string,
      nextHref: string,
      lastKey: string,
    ) => boolean>(maintainedSource, "zhfShouldAbortForHref", {
      extractBvid,
      routeVideoKey,
    });
    expect(
      abort(
        "https://www.zhihu.com/question/1/answer/20",
        "https://www.zhihu.com/question/1",
        "answer_20:P1",
      ),
    ).toBe(false);
    expect(
      abort(
        "https://www.zhihu.com/question/1/answer/20",
        "https://www.zhihu.com/question/1/answer/99",
        "answer_20:P1",
      ),
    ).toBe(true);
  });

  it("adapter keeps mermaid and HTML folio render kinds from crossing", () => {
    const kind = sourceFunction<
      (run: { promptId?: string; promptName?: string }, text: string) => string
    >(maintainedSource, "zhfPostprocessKind", {
      state: { aiViewingPreprocess: false },
      currentAiWorkbenchStage: () => "postprocess",
      DEFAULT_HTML_FOLIO_PROMPT_ID: "builtin-html-reading-folio",
      DEFAULT_PROMPT_ID: "builtin-mermaid-learning-map",
    });
    const mixed =
      '```mermaid\nflowchart TD\nA["x"]\n```\n<article>plain</article>';
    expect(kind({ promptId: "builtin-mermaid-learning-map" }, mixed)).toBe(
      "mermaid",
    );
    expect(
      kind(
        { promptId: "builtin-html-reading-folio" },
        '<article class="bsb-folio"><h1>读</h1></article>',
      ),
    ).toBe("folio");
    expect(
      kind(
        { promptId: "builtin-mermaid-learning-map" },
        '```html\n<article class="bsb-folio"></article>\n```',
      ),
    ).toBe("mermaid");
  });

  it("renders PRE chunk boundary variables in the maintained product path", () => {
    const render = sourceFunction<UnknownFunction>(
      maintainedSource,
      "renderPromptTemplate",
    );
    expect(
      render("{{chunkStart}}|{{coreStart}}|{{chunkEnd}}", {
        chunkStart: "00:30",
        coreStart: "01:00",
        chunkEnd: "02:00",
      }),
    ).toBe("00:30|01:00|02:00");
  });

  it("clears transcript search state when SPA navigation changes videos", () => {
    const navigateSource = extractFunctionSource(maintainedSource, "onMaybeNavigate");

    expect(navigateSource).toContain('state.transcriptQuery = ""');
    expect(navigateSource).toContain("state.transcriptFilteredIndexes = null");
    expect(navigateSource).toContain("transcriptSearch.value = \"\"");
  });

  it("resets preprocess view to raw when SPA navigation aborts AI state", () => {
    const abortSource = extractFunctionSource(
      maintainedSource,
      "abortAiForAutoNavigation",
    );
    expect(abortSource).toContain('state.aiInputView = "raw"');
    expect(abortSource).toContain("state.preprocessRun = null");
  });

  it("falls back preprocess canvas to raw when processed text is empty", () => {
    const canvasSource = extractFunctionSource(
      maintainedSource,
      "renderPreprocessCanvas",
    );
    expect(canvasSource).toContain(
      'if (state.aiInputView === "processed" && !processed && raw)',
    );
    expect(canvasSource).toContain('state.aiInputView = "raw"');
  });

  it("bridges pure monorepo cores when SubBatch bootstrap is present", () => {
    expect(maintainedSource).toContain("SubBatchMonorepo");
    expect(extractFunctionSource(maintainedSource, "extractBvid")).toContain(
      "SubBatch?.SubBatchMonorepo?.bilibili?.extractBvid",
    );
    expect(extractFunctionSource(maintainedSource, "detectContext")).toContain(
      "SubBatch?.SubBatchMonorepo?.bilibili?.detectContext",
    );
    expect(extractFunctionSource(maintainedSource, "routeVideoKey")).toContain(
      "SubBatch?.SubBatchMonorepo?.bilibili?.routeVideoKey",
    );
    expect(
      extractFunctionSource(maintainedSource, "renderPromptTemplate"),
    ).toContain("SubBatch?.SubBatchMonorepo");
  });

  it("bridges subtitle export/library groups to monorepo core (no dual implementation)", () => {
    // Architecture: product body is a thin bridge; rules live only in packages/core.
    expect(maintainedSource).toContain("function subbatchCore(");
    expect(maintainedSource).toContain("function coreCall(");
    expect(maintainedSource).toContain('coreCall("buildSubtitleExportRelativePath"');
    expect(maintainedSource).toContain('coreCall("upsertIndexForExportItem"');
    expect(maintainedSource).toContain('coreCall("buildLibraryRenderNodes"');
    expect(maintainedSource).toContain('coreCall("attachSelectionGroupMeta"');
    expect(maintainedSource).toContain('coreCall("attachCollectionGroupMeta"');
    expect(maintainedSource).toContain('coreCall("applyUgcSeasonToItems"');
    expect(maintainedSource).toContain('coreCall("normalizeExportItem"');
    expect(maintainedSource).toContain('coreCall("suggestCaptureMode"');
    expect(maintainedSource).toContain("function syncCaptureModeFromItem(");
    expect(maintainedSource).toContain("function downloadSubtitleExportBatch(");
    expect(maintainedSource).toContain("function stampUgcSeasonGroupMeta(");
    expect(maintainedSource).toContain("auto_promoted_ugc_season");
    expect(maintainedSource).toContain("folder-expand-all");
    expect(maintainedSource).toContain("GM_download");
    expect(maintainedSource).toContain("conflictAction");
    expect(maintainedSource).toContain("syncCaptureModeFromItem(liveItem");
    // Must NOT re-implement sanitize / index rules inline (architecture guard).
    expect(maintainedSource).not.toContain(".replace(/\\./g, \"·\")");
    expect(maintainedSource).not.toContain("kind: \"video\"");

    const batch = extractFunctionSource(maintainedSource, "downloadSubtitleExportBatch");
    expect(batch).toContain("normalizeExportItem");
    expect(batch).toContain("upsertIndexForExportItem");
    expect(batch).toContain("buildSubtitleExportRelativePath");
    expect(batch).toContain("buildGroupMetaPatches");
    expect(batch).toContain("applyGroupMetaPatchToItems");
    expect(batch).toContain('overwrite: true');

    const doBatch = extractFunctionSource(maintainedSource, "doBatch");
    expect(doBatch).toContain("downloadSubtitleExportBatch(pool, ext, convert)");
    expect(doBatch).not.toContain('`${it.bvid}${it.page > 1 ? "_P"');
  });

  it("uses two-pane Knowledge Workspace (Navigator | Reader)", () => {
    expect(maintainedSource).toContain("function knowledgeNavigatorHtml(");
    expect(maintainedSource).toContain("function knowledgeReaderHtml(");
    expect(maintainedSource).toContain("function knowledgeContextHtml(");
    expect(maintainedSource).toContain('data-role="knowledge-nav"');
    expect(maintainedSource).toContain('data-role="knowledge-nav-split"');
    expect(maintainedSource).toContain("bsb-knowledge-reader");
    expect(maintainedSource).toContain("bsb-knowledge-evidence-chip");
    expect(maintainedSource).toContain("knowledgeNavW");
    expect(maintainedSource).toContain("--bsb-knowledge-nav-w");
    expect(maintainedSource).not.toContain('data-role="knowledge-tree-split"');
    expect(maintainedSource).not.toContain('data-role="knowledge-list-split"');
    expect(maintainedSource).not.toContain("data-knowledge-workspace-tree-toggle");
    expect(maintainedSource).toContain("Enter 发送");
    // Knowledge 页不得无条件 display:flex，否则会叠在 AI/字幕上。
    expect(maintainedSource).not.toMatch(
      /\[data-view-panel="knowledge"\]\s*\{\s*min-height:0;\s*height:100%;\s*display:flex/,
    );
    expect(maintainedSource).toContain(
      '.bsb-view[data-view-panel="knowledge"]',
    );
    // Knowledge answers reuse AI 处理字幕 segmented card chrome.
    expect(maintainedSource).toContain("function knowledgeAnswerReadingBlocks(");
    expect(maintainedSource).toContain("function renderKnowledgeAnswerCards(");
    expect(maintainedSource).toContain("bsb-knowledge-answer-card");
    expect(maintainedSource).toContain("bsb-preprocess-block bsb-knowledge-answer-card");
    // Markdown semantic highlight layer: ==phrase== → highlighter marks.
    expect(maintainedSource).toContain("function decorateMarkdownHighlights(");
    expect(maintainedSource).toContain("bsb-md-highlight");
    expect(maintainedSource).toContain("【阅读强调】");
    expect(maintainedSource).toContain("==关键短语==");
    expect(maintainedSource).toContain("PROMPT_SCHEMA_VERSION = 8");
    expect(maintainedSource).toContain("function sendStudioChat(");
    expect(maintainedSource).toContain("<strong>对话</strong>");
    expect(maintainedSource).toContain("function flowTaskModelsHtml(");
    expect(maintainedSource).toContain("function bindFlowModelDrag(");
    expect(maintainedSource).toContain("function compressStudioTranscript(");
    expect(maintainedSource).toContain("function refreshStudioMemory(");
    expect(maintainedSource).toContain("data-ai-stage=\"chat\"");
    expect(maintainedSource).toContain("看完能懂");
    expect(maintainedSource).toContain("builtin-html-reading-folio");
    expect(maintainedSource).toContain("function extractHtmlFolioSource(");
    expect(maintainedSource).toContain("function mountHtmlFolio(");
    expect(maintainedSource).toContain("bsb-folio-shell");
    // Knowledge MD/math: full-doc prepare + lib ensure before paint.
    expect(maintainedSource).toContain("function ensureKnowledgeRenderLibs(");
    expect(maintainedSource).toContain("function knowledgeChunkToHtml(");
    expect(maintainedSource).toContain("function hydrateKnowledgeAnswerDom(");
    expect(maintainedSource).toContain('ADD_ATTR: ["target", "rel", "aria-label", "data-bsb-m", "class", "style", "xmlns", "encoding"]');
    // AI 处理字幕 cards share Knowledge MD/math/highlight rendering.
    expect(maintainedSource).toContain("function renderProcessedTranscriptBodyHtml(");
    expect(maintainedSource).toContain("bsb-preprocess-block-body bsb-md-rich");
    expect(maintainedSource).toContain("function wrapFirstTextOccurrence(");
  });

  it("refreshes the preprocess canvas after automatic subtitle capture", () => {
    const captureStart = maintainedSource.indexOf(
      "async function autoCaptureCurrentVideo(",
    );
    const captureEnd = maintainedSource.indexOf("// ─── SPA watch", captureStart);
    const refreshStatement =
      'if (currentAiWorkbenchStage() === "preprocess") await renderPreprocessCanvas()';

    expect(captureStart).toBeGreaterThan(0);
    expect(captureEnd).toBeGreaterThan(captureStart);
    expect(maintainedSource.slice(captureStart, captureEnd)).toContain(refreshStatement);
  });
});
