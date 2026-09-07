# P4 / P4.5 Userscript 真实接管

## Gate 策略

构建已拆成两条路径：

| 命令 | 产物 | 构建内容 |
| --- | --- | --- |
| `pnpm build:userscript` | `dist/userscript/loop-zhihu-flow.user.js` | **正式发布** — monorepo bootstrap + 完整维护版主体 |
| `pnpm build:pure-userscript` | `dist/userscript/subbatch.pure.user.js` | 实验用途 — 仅 monorepo API，尚无产品 boot/UI |

- Legacy Golden Reference：`legacy/Bili-SubBatch-v6.0.2.user.js`（只读，SHA-256 校验）。
- Maintained Source：`loop-zhihu.js`（唯一源码，不含 metadata / adapter）；adapter 仅来自 `scripts/zhihu-adapter.inc.js`。
- `dist/` 是纯输出：正式构建不得读取旧 dist，连续构建必须得到相同 SHA-256。
- 正式产物验证：metadata 唯一、无 runtime module 依赖、adapter block 唯一、关键能力标记齐全。
- Pure 验证：不得包含完整维护版主体，也不得作为正式升级产物发布。

P4.5 目标：把生产逻辑逐步从「整包拼接 Legacy」迁移到 monorepo 模块；每迁一个模块先补 `legacy vs new` differential test，再从生产路径删除对应 legacy 实现。当 legacy body 依赖降到 0 时，P4 才算真正完成。

## P2 状态收敛

- `state.zhfSessions` 是按篇 AI Session 的权威状态；所有读取/写入经过 adapter 内的 Session Store 边界。
- `state.aiRuns` / `aiSessionInput` / `preprocessRun` 等旧字段仅是当前 Session 投给 Studio UI 的兼容视图；`zhfProjectedSessionKey` 明确标识这份视图属于哪一篇。
- `zhfProjectSessionToLegacy()` 只做 Store → View 投影；可复制的 input / preprocess 对象不与 Session 源对象共享引用。
- Session 完成判断与 preprocess progress patch 已收进 `packages/zhihu/src/session-cache.ts`，adapter 只负责 DOM、持久化和运行时副作用。

## P3 最终业务状态收口

- `commitAiSessionBusinessState()` 是 maintained AI pipeline 写回当前 Session 的唯一桥；实际 Store 写入统一落到 `zhfCommitLegacyBusinessState()`。
- 首次分析、单模型重跑、全部重跑、PRE 初始化/完成/失败都会在业务边界显式 commit；`AiRun` 流式对象仍与当前 Session 共享 Map，避免复制实时状态。
- `aiRaw` / `aiPendingText` / `aiRenderedText` / 当前 tab 等仅属于 Studio 渲染视图，不强行进入 Functional Core。
- SPA/滚动换帖不再维护第二份“清空全部 AI 状态”实现；`abortAiForAutoNavigation()` 只提交当前 Session，展示切换由 Session Projection 负责。

## 已抽取并通过差分测试（尚未全部接入产品调用链）

- Shared Content / Transcript / Artifact / Prompt / Knowledge / Job Schema（含 v6 持久化键与枚举兼容）
- PromptStage 契约：`preprocess` / `postprocess` / `knowledge`
- Shortcut Command ID 契约：`toggle-panel` / `open-processed` / `open-postprocess` / `toggle-dock`
- `renderPromptTemplate`（含 `chunkStart` / `coreStart` / `chunkEnd`）
- Bilibili route key、`detectContext`、`extractUrlHints`、字幕格式化 Pure Core
- PRE chunk / overlap / stitch / cache key Pure Core
- Prompt / Mermaid / Knowledge / shortcut Pure Core（含 editable / IME / repeat / AltGr 保护）
- Runtime Ports：Storage / Network（stream + abort）/ Clipboard / Style / Shortcut / Page(SPA) / Hub stub
- Userscript Host Adapter：SPA（pushState / replaceState / popstate / hashchange / pageshow / visibilitychange / URL poll）

## 仍由 compat body 承载（尚未从产品路径删除）

- Bilibili API / WBI 与合集扫描 orchestration
- Studio DOM / CSS UI
- 浏览器内 PRE / POST Worker Pool 与模型请求编排
- Mermaid / Markdown 第三方渲染加载
- Knowledge IndexedDB 与 Thread Tree UI
- 播放器联动、Selection Toolbar

这些模块不会一次性重写 UI；后续每次接管都必须先扩充 Golden / differential tests，再把真实调用点切到新模块、删除维护版中的旧实现。仅复制函数并不算接管。

## 迁移契约（不可破坏）

1. PromptStage 只能是 `preprocess` | `postprocess` | `knowledge`
2. Shortcut ID 必须保持 v6 持久化值，禁止 `open-ai` / `run-post` 之类改名
3. GM storage key / builtin prompt id 见 `packages/schemas/src/persistence.ts`
4. 在产品 boot/UI 完成接管前，`build:userscript` 必须保留完整维护版主体
