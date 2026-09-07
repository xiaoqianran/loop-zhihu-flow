import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { Script } from "node:vm";

import {
  DIST_USERSCRIPT_RELATIVE,
  LEGACY_BODY_MARKER,
  ZHIHU_ADAPTER_END,
  ZHIHU_ADAPTER_START,
} from "./userscript-build-utils";

const projectRoot = process.cwd();
const outputPath = resolve(projectRoot, DIST_USERSCRIPT_RELATIVE);

const requiredMetadata = [
  "// @version      6.9.25",
  "// @run-at       document-idle",
  "// @match        https://www.zhihu.com/*",
  "// @match        https://zhuanlan.zhihu.com/*",
  "// @grant        GM_xmlhttpRequest",
  "// @grant        GM_setClipboard",
  "// @grant        GM_addStyle",
  "// @grant        GM_info",
  "// @grant        GM_setValue",
  "// @grant        GM_getValue",
  "// @grant        GM_deleteValue",
  "// @grant        GM_download",
  "// @grant        unsafeWindow",
];

const requiredCapabilities = [
  "function boot()",
  "function detectContext(",
  "function loadAllListItems(",
  "function fetchSubtitle(",
  "function splitCuesForPreprocess(",
  "function requestChatCompletion(",
  "function renderAiResultTabs(",
  "function parseKnowledgeOutput(",
  "function bindGlobalShortcuts(",
  "function downloadSubtitleExportBatch(",
  "loop-zhihu-flow",
  "zhihuan-knowledge-v1",
  "function zhfAfterBoot(",
] as const;

function hash(source: string): string {
  return createHash("sha256").update(source).digest("hex");
}

async function verify(): Promise<void> {
  const [output, outputStats] = await Promise.all([
    readFile(outputPath, "utf8"),
    stat(outputPath),
  ]);
  if (!output.startsWith("// ==UserScript==\n")) {
    throw new Error("Userscript metadata must be the first output bytes");
  }
  if ((output.match(/\/\/ ==UserScript==/g) ?? []).length !== 1) {
    throw new Error("Output must contain exactly one metadata header");
  }
  for (const row of requiredMetadata) {
    if (!output.includes(row)) throw new Error(`Missing metadata row: ${row}`);
  }
  if (/^\s*(?:import|export)\s/m.test(output) || /\brequire\s*\(/.test(output)) {
    throw new Error("Output contains a runtime module dependency");
  }
  new Script(output, { filename: "loop-zhihu-flow.user.js" });

  const marker = `${LEGACY_BODY_MARKER}\n`;
  const markerIndex = output.indexOf(marker);
  if (markerIndex < 0) throw new Error("Maintained full-feature runtime marker not found");
  const outputBehaviorBody = output.slice(markerIndex + marker.length);
  const adapterStartCount = outputBehaviorBody.split(ZHIHU_ADAPTER_START).length - 1;
  const adapterEndCount = outputBehaviorBody.split(ZHIHU_ADAPTER_END).length - 1;
  if (adapterStartCount !== 1 || adapterEndCount !== 1) {
    throw new Error(
      `Production userscript must contain exactly one adapter block (start=${adapterStartCount}, end=${adapterEndCount})`,
    );
  }
  for (const capability of requiredCapabilities) {
    if (!outputBehaviorBody.includes(capability)) {
      throw new Error(`Production userscript lost capability marker: ${capability}`);
    }
  }
  if (outputStats.size < 200_000) {
    throw new Error("Production output is unexpectedly small");
  }

  console.log(
    `Verified ${outputPath}: executable monorepo bootstrap plus maintained full-feature runtime (sha256 ${hash(output)})`,
  );
}

void verify();
