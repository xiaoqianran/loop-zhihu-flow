export interface UserscriptMetadata {
  name: string;
  namespace: string;
  version: string;
  description: string;
  author: string;
  match: string[];
  connect: string[];
  grant: string[];
  runAt: string;
  license: string;
}

export const userscriptMetadata: UserscriptMetadata = {
  name: "知环 (loop-zhihu-flow)",
  namespace: "https://github.com/xiaoqianran/loop-zhihu-flow",
  version: "6.9.25",
  description:
    "知乎知识阅读工作台。整份复刻 Bili SubBatch 6.9.3 Studio Shell / AI / Knowledge；采集改为知乎 DOM（回答·文章·想法·主页全收）。",
  author: "loop-zhihu-flow",
  match: ["https://www.zhihu.com/*", "https://zhuanlan.zhihu.com/*"],
  connect: ["*", "cdn.jsdelivr.net"],
  grant: [
    "unsafeWindow",
    "GM_xmlhttpRequest",
    "GM_setClipboard",
    "GM_addStyle",
    "GM_info",
    "GM_setValue",
    "GM_getValue",
    "GM_deleteValue",
    "GM_download",
  ],
  runAt: "document-idle",
  license: "MIT",
};

export function renderUserscriptMetadata(
  metadata: UserscriptMetadata = userscriptMetadata,
): string {
  const rows = [
    "// ==UserScript==",
    `// @name         ${metadata.name}`,
    `// @namespace    ${metadata.namespace}`,
    `// @version      ${metadata.version}`,
    `// @description  ${metadata.description}`,
    `// @author       ${metadata.author}`,
    ...metadata.match.map((value) => `// @match        ${value}`),
    ...metadata.connect.map((value) => `// @connect      ${value}`),
    ...metadata.grant.map((value) => `// @grant        ${value}`),
    `// @run-at       ${metadata.runAt}`,
    `// @license      ${metadata.license}`,
    "// ==/UserScript==",
  ];
  return rows.join("\n");
}
