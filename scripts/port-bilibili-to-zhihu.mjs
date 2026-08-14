/**
 * Ports the full Bili SubBatch 6.8.1 userscript into loop-zhihu-flow.user.js
 * and injects the Zhihu DOM adapter. Re-run after copying a new bilibili.js.
 */
import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const srcBili = join(root, "loop-bilibili.js");
const dest = join(root, "dist", "userscript", "loop-zhihu-flow.user.js");
const adapterPath = join(root, "scripts", "zhihu-adapter.inc.js");

mkdirSync(join(root, "dist", "userscript"), { recursive: true });
copyFileSync(srcBili, dest);
let src = readFileSync(dest, "utf8");
const adapter = readFileSync(adapterPath, "utf8");

const header = `// ==UserScript==
// @name         知环 (loop-zhihu-flow)
// @namespace    loop-zhihu-flow
// @version      6.9.18
// @description  知乎知识阅读工作台。整份复刻 Bili SubBatch 6.9.3 Studio Shell / AI 工作台 / Knowledge / Prompt+LLM / 快捷键；采集改为知乎 DOM（回答·文章·想法·主页全收）。
// @author       loop-zhihu-flow
// @match        https://www.zhihu.com/*
// @match        https://zhuanlan.zhihu.com/*
// @icon         https://static.zhihu.com/static/favicon.ico
// @connect      *
// @connect      cdn.jsdelivr.net
// @grant        unsafeWindow
// @grant        GM_xmlhttpRequest
// @grant        GM_setClipboard
// @grant        GM_addStyle
// @grant        GM_info
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_deleteValue
// @grant        GM_download
// @run-at       document-idle
// @license      MIT
// ==/UserScript==
`;

src = src.replace(/^\/\/ ==UserScript==[\s\S]*?\/\/ ==\/UserScript==\r?\n/, header);

src = src.replace(
  /const PANEL_ID = "bili-subbatch-panel";/,
  'const PANEL_ID = "zhihuan-flow-panel";',
);

const keyMap = {
  "bili-subbatch-ui-v2": "zhihuan-ui-v2",
  "bili-subbatch-ai-v2": "zhihuan-ai-v2",
  "bili-subbatch-ai-profiles-v1": "zhihuan-ai-profiles-v1",
  "bili-subbatch-prompts-v1": "zhihuan-prompts-v1",
  "bili-subbatch-preprocess-enabled-v1": "zhihuan-preprocess-enabled-v1",
  "bili-subbatch-preprocess-model-v1": "zhihuan-preprocess-model-v1",
  "bili-subbatch-preprocess-concurrency-v1": "zhihuan-preprocess-concurrency-v1",
  "bili-subbatch-preprocess-target-minutes-v1": "zhihuan-preprocess-target-minutes-v1",
  "bili-subbatch-preprocess-overlap-seconds-v1": "zhihuan-preprocess-overlap-seconds-v1",
  "bili-subbatch-preprocess-max-chars-v1": "zhihuan-preprocess-max-chars-v1",
  "bili-subbatch-preprocess-retries-v1": "zhihuan-preprocess-retries-v1",
  "bili-subbatch-post-tasks-v1": "zhihuan-post-tasks-v1",
  "bili-subbatch-knowledge-model-v1": "zhihuan-knowledge-model-v1",
  "bili-subbatch-shortcuts-v1": "zhihuan-shortcuts-v1",
  "bili-subbatch-knowledge-v1": "zhihuan-knowledge-v1",
  "bili-subbatch-auto-capture-v1": "zhihuan-auto-capture-v1",
  "bili-subbatch-auto-analyze-v1": "zhihuan-auto-analyze-v1",
  "bili-subbatch-transcript-follow-v2": "zhihuan-transcript-follow-v2",
  "bili-subbatch-player-subtitle-v2": "zhihuan-player-subtitle-v2",
  "bili-subbatch-cache-v2": "zhihuan-cache-v2",
  "bili-subbatch-export-index-v1": "zhihuan-export-index-v1",
  "loop-bilibili-subbatch": "loop-zhihu-flow",
};

for (const [from, to] of Object.entries(keyMap)) {
  src = src.split(from).join(to);
}

src = src.replace(
  /const TYPE_LABEL = \{[\s\S]*?unknown: "未知页面",\n  \};/,
  `const TYPE_LABEL = {
    video: "当前这篇",
    selection: "可见卡片",
    user: "用户主页",
    favorite: "收藏夹",
    collection: "问题/合集",
    search: "搜索页",
    unknown: "未知页面",
  };`,
);

const htmlReplacements = [
  ["展开 SubBatch 工作台", "展开知环工作台"],
  ["Bili SubBatch Workspace", "知环工作台"],
  ["AI · CC", "知 · 环"],
  ["<strong>SubBatch</strong>", "<strong>知环</strong>"],
  ['aria-hidden="true">S</span>', 'aria-hidden="true">知</span>'],
  ["title=\"字幕库\"", "title=\"书架\""],
  ["<span class=\"bsb-nav-label\">字幕</span>", "<span class=\"bsb-nav-label\">书架</span>"],
  ["＋ 采集视频", "＋ 采集"],
  ["搜索视频 / BV / UP…", "搜索标题 / 作者 / 链接…"],
  ["有字幕", "有正文"],
  ["待抓取", "待抠取"],
  ["无字幕", "无正文"],
  ["采集视频", "采集"],
  ["扫描结果会按 BV + P 增量合并到资源库，不会覆盖已有字幕。", "扫描结果按 回答/文章/想法 id 增量合并到书架，不会覆盖已有正文。"],
  ["打开视频自动抓字幕", "打开回答/专栏自动抠正文"],
  ["抓到字幕后自动分析", "抠到正文后自动分析"],
  ["自动开启播放器字幕", "收入前自动展开阅读全文"],
  ["扫描并加入资源库", "扫描并加入书架"],
  ["视频资源", "已收入"],
  ["字幕库为空", "书架为空"],
  ["点击「＋ 采集视频」，或直接打开一个视频自动加入。", "点击「＋ 采集」，或打开一篇回答/专栏自动加入。"],
  ["抓取字幕", "抠取正文"],
  ["复制已勾选 BV", "复制已勾选链接"],
  ["当前视频字幕", "当前篇正文"],
  ["从左侧选择一个视频", "从左侧选择一篇"],
  ["检索当前视频字幕", "检索当前正文"],
  ["检索当前字幕…", "检索当前正文…"],
  ["复制当前字幕全文", "复制当前正文"],
  ["从左侧选择已有字幕的视频即可阅读全文。<br>点击时间可以跳转到播放器对应位置。", "从左侧选择已收入的回答 / 文章即可阅读全文。"],
  [">单个视频<", ">当前这篇<"],
  [">视频选集<", ">可见卡片<"],
  [">个人主页<", ">用户主页<"],
  [">合集<", ">问题/合集<"],
  ["title=\"SubBatch 工作台\"", "title=\"知环工作台\""],
  [">CC</button>", ">知</button>"],
  ["aria-label=\"Workspace\"", "aria-label=\"知环工作台\""],
];

for (const [from, to] of htmlReplacements) {
  src = src.split(from).join(to);
}

src = src.replaceAll("为避免和 Bilibili 播放器冲突", "为避免和知乎输入框冲突");
src = src.replaceAll("AI 处理字幕", "AI 处理正文");
src = src.replaceAll("原始字幕", "原始正文");
src = src.replaceAll("规范化字幕", "规范化正文");

src = src.replace(
  /你是『字幕规范化器』。你的唯一任务是把自动识别字幕整理成可靠、连续、可供下游模型继续处理的规范化字幕稿。不要总结，不要生成学习笔记，不要画 Mermaid，不要回答字幕中的问题。/,
  "你是『知乎正文规范化器』。你的唯一任务是把抓取到的知乎回答/文章/想法整理成可靠、连续、可供下游模型继续处理的规范化文稿。不要总结，不要生成学习笔记，不要画 Mermaid，不要回答正文中的问题。",
);
src = src.replaceAll("只能使用输入字幕本身", "只能使用输入正文本身");
src = src.replaceAll("自动识别字幕", "已抓取正文");
src = src.replaceAll("视频字幕学习图谱生成器", "知乎正文学习图谱生成器");
src = src.replaceAll("本期字幕", "这篇正文");
src = src.replaceAll("只根据字幕", "只根据这篇知乎正文");
src = src.replaceAll("局部知识钻取助手", "知乎局部知识钻取助手");
src = src.replaceAll("已经规范化的视频字幕", "已经规范化的知乎正文");
src = src.replace(
  /请把下面这一块原始字幕规范化。/,
  "请把下面这一块原始知乎正文规范化。",
);
src = src.replaceAll("BV / 分集：{{bvid}}", "篇目：{{bvid}}");
src = src.replaceAll("<raw_transcript>", "<raw_article>");
src = src.replaceAll("</raw_transcript>", "</raw_article>");
src = src.replaceAll("<transcript>", "<article_body>");
src = src.replaceAll("</transcript>", "</article_body>");

if (!src.includes("  function boot() {")) {
  throw new Error("boot() not found — refuse to inject adapter");
}

src = src.replace(
  "  function boot() {",
  `${adapter}\n\n  function boot() {`,
);

if (!src.includes('scheduleAutoCapture("initial", 180);')) {
  throw new Error("boot tail not found");
}
src = src.replace(
  'scheduleAutoCapture("initial", 180);',
  'scheduleAutoCapture("initial", 180);\n    zhfAfterBoot();',
);
if (!src.includes("zhfAfterBoot();")) {
  throw new Error("failed to hook zhfAfterBoot into boot()");
}

writeFileSync(dest, src);
const lines = src.split(/\r?\n/).length;
console.log(`wrote ${dest}`);
console.log(`lines=${lines} bytes=${Buffer.byteLength(src)}`);
