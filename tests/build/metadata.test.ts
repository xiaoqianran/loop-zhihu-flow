import { describe, expect, it } from "vitest";

import {
  renderUserscriptMetadata,
  userscriptMetadata,
} from "../../apps/userscript/metadata";

describe("Userscript metadata", () => {
  it("uses Zhihu identity on SubBatch 6.9.18 metadata", () => {
    const header = renderUserscriptMetadata();
    expect(userscriptMetadata.version).toBe("6.9.18");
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
});
