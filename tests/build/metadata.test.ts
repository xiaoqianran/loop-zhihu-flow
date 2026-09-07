import { describe, expect, it } from "vitest";

import {
  renderUserscriptMetadata,
  userscriptMetadata,
} from "../../apps/userscript/metadata";

import {
  ZHIHU_ADAPTER_END,
  ZHIHU_ADAPTER_START,
  spliceZhihuAdapter,
} from "../../scripts/userscript-build-utils";

describe("Userscript metadata", () => {
  it("uses Zhihu identity on SubBatch 6.9.25 metadata", () => {
    const header = renderUserscriptMetadata();
    expect(userscriptMetadata.version).toBe("6.9.25");
    expect(header).toContain("// @name         知环 (loop-zhihu-flow)");
    expect(header).toContain(
      "// @namespace    https://github.com/xiaoqianran/loop-zhihu-flow",
    );
    expect(header).toContain("// @match        https://www.zhihu.com/*");
    expect(header).toContain("// @match        https://zhuanlan.zhihu.com/*");
    expect(header).toContain("// @grant        GM_xmlhttpRequest");
    expect(header).toContain("// @grant        GM_download");
    expect(header).toContain("// @run-at       document-idle");
  });

  it("injects the Zhihu adapter idempotently", () => {
    const base = [
      "(() => {",
      "  const stable = true;",
      "",
      "  function boot() {",
      "    void stable;",
      "  }",
      "})();",
      "",
    ].join("\n");
    const adapter = "  // \u77e5\u73af adapter\n  function adapterEntry() {}";
    const once = spliceZhihuAdapter(base, adapter);
    const twice = spliceZhihuAdapter(once, adapter);

    expect(twice).toBe(once);
    expect(once.split(ZHIHU_ADAPTER_START)).toHaveLength(2);
    expect(once.split(ZHIHU_ADAPTER_END)).toHaveLength(2);
  });
});
