# 知环 / loop-zhihu-flow

知乎知识阅读工作台。仓库结构对齐 [loop-bilibili-flow](https://github.com/xiaoqianran/loop-bilibili-flow)（SubBatch 6.9.3 monorepo）：`apps/` + `packages/` + 维护版主体 + compat 构建。

采集层换成知乎 DOM。不要跑本地端口，不要 OpenCLI。

## 安装油猴

正式产物：

1. `pnpm install`
2. `pnpm build:userscript`
3. Tampermonkey 导入 `userscript/loop-zhihu-flow.user.js`（与 `dist/userscript/subbatch.user.js` 相同）

或直接装已经构建好的 `userscript/loop-zhihu-flow.user.js`。

## 开发命令

```bash
pnpm install
pnpm typecheck
pnpm lint
pnpm test
pnpm build:userscript          # 正式完整功能版（bootstrap + 维护版 6.9.3 知乎主体）
pnpm build:pure-userscript     # 实验 API bundle（无产品 UI）
node scripts/port-bilibili-to-zhihu.mjs   # 从 loop-bilibili.js 再生成 loop-zhihu.js
```

| 产物 | 路径 |
| --- | --- |
| 安装用 userscript | `userscript/loop-zhihu-flow.user.js` |
| 正式构建 | `dist/userscript/subbatch.user.js` |
| 兼容别名 | `dist/userscript/subbatch.compat.user.js` |
| 实验 pure | `dist/userscript/subbatch.pure.user.js` |

## 和 B 站仓库的对应

| loop-bilibili-flow | loop-zhihu-flow |
| --- | --- |
| `packages/bilibili` | `packages/zhihu` |
| `loop-bilibili.js` | `loop-zhihu.js`（6.9.3 主体 + 知乎 adapter） |
| `legacy/Bili-SubBatch-v6.0.2.user.js` | 同源 Golden Reference，证明从哪份基线迁过来 |
| 打开视频自动抓字幕 | 打开回答/专栏自动抠正文 |

`packages/core`、`runtime`、`schemas`、`ui`、构建脚本与 B 站仓库同一套。

## 页面怎么收

| 页面 | 操作 |
|------|------|
| 回答 / 专栏 / 想法 | 卡片「收入知环」；打开后默认同 B 站自动抓取 |
| 问题页 | 采集「可见卡片」 |
| 用户主页 | 扫描走 回答 → 文章 → 想法 |

`Ctrl+B` 召唤面板。S/M/L、贴边、AI 工作台、Knowledge、Prompt/LLM 设置与 6.9.3 相同。
