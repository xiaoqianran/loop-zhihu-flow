import { describe, expect, it } from "vitest";

import {
  decideScriptLoad,
  extractHtmlFolioSource,
  isHtmlFolioSourceForRun,
  looksLikeHtmlFolio,
  mermaidDomId,
  paneShouldShow,
  postprocessRenderKind,
  resolvePageGlobal,
  sanitizeReadingHtml,
  splitMermaidDocument,
} from "@subbatch/core";

const folio = `<article class="bsb-folio"><h1>阅读</h1></article>`;
const mermaid = "# 图\n\n```mermaid\nflowchart TD\nA[\"概念\"] --> B[\"结论\"]\n```";
const mixedMermaid = `${mermaid}\n\n<article>不要把我当阅读页</article>`;

describe("postprocess render kind", () => {
  it("binds mermaid / HTML by prompt id, not by stray tags", () => {
    expect(
      postprocessRenderKind({
        promptId: "builtin-mermaid-learning-map",
        text: mixedMermaid,
        stage: "postprocess",
      }),
    ).toBe("mermaid");
    expect(
      postprocessRenderKind({
        promptId: "builtin-html-reading-folio",
        text: folio,
        stage: "postprocess",
      }),
    ).toBe("folio");
    expect(
      isHtmlFolioSourceForRun({
        promptId: "builtin-mermaid-learning-map",
        text: `\`\`\`html\n${folio}\n\`\`\``,
        stage: "postprocess",
      }),
    ).toBe(false);
  });

  it("does not treat preprocess / chat canvases as folio", () => {
    expect(
      postprocessRenderKind({
        promptId: "builtin-html-reading-folio",
        text: folio,
        viewingPreprocess: true,
      }),
    ).toBe("markdown");
    expect(
      postprocessRenderKind({
        promptId: "builtin-html-reading-folio",
        text: folio,
        stage: "chat",
      }),
    ).toBe("markdown");
  });

  it("only extracts a real folio article, not a bare <article>", () => {
    expect(looksLikeHtmlFolio(mixedMermaid)).toBe(false);
    expect(extractHtmlFolioSource(mixedMermaid)).toBe("");
    expect(extractHtmlFolioSource(`\`\`\`html\n${folio}\n\`\`\``)).toBe(folio);
    expect(extractHtmlFolioSource(folio)).toBe(folio);
    expect(extractHtmlFolioSource("<article>plain</article>")).toBe("");
  });

  it("splits mermaid documents without losing source when SVG cannot render", () => {
    const parsed = splitMermaidDocument(
      "# 总览\n\n## 关系\n\n```mermaid\nflowchart TD\nA[\"概念\"] --> B[\"结论\"]\n```\n",
    );
    expect(parsed.title).toBe("总览");
    expect(parsed.sections).toHaveLength(1);
    expect(parsed.sections[0]?.heading).toBe("关系");
    expect(parsed.sections[0]?.mermaid).toContain("flowchart TD");
  });

  it("strips dangerous HTML and never hangs on a finished failed script", () => {
    expect(
      sanitizeReadingHtml(
        `<article class="bsb-folio"><script>alert(1)</script><p onclick="x()">读</p></article>`,
      ),
    ).not.toMatch(/script|onclick/i);
    expect(decideScriptLoad({ globalAvailable: true })).toBe("ready");
    expect(decideScriptLoad({ markedReady: true, globalAvailable: false })).toBe(
      "failed",
    );
    expect(decideScriptLoad({ markedFailed: true })).toBe("failed");
    expect(paneShouldShow("run-a", "run-a")).toBe(true);
    expect(paneShouldShow("run-a", "run-b")).toBe(false);
  });

  it("reads mermaid from the page window and builds a valid render id", () => {
    expect(
      resolvePageGlobal("mermaid", [
        {},
        { mermaid: { render: () => "ok" } },
      ]),
    ).toEqual({ render: expect.any(Function) });
    expect(mermaidDomId("zhf-mmd", 2)).toMatch(/^[A-Za-z][A-Za-z0-9]*$/);
  });
});
