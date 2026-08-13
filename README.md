# 知环

**只装一份油猴：`userscript/loop-zhihu-flow.user.js`（约 1.87 万行）。不要跑本地端口，不要 OpenCLI。**

这不是缩水壳。产品体几乎整份来自 `../bilibili.js` **Bili SubBatch 6.8.1**（Studio Shell、AI 工作台、Knowledge、Prompt/LLM 双栏设置、快捷键、流式 Markdown、Mermaid、KaTeX、IndexedDB 缓存）。采集层换成知乎 DOM。

重新从 B 站脚本生成：

```bash
node scripts/port-bilibili-to-zhihu.mjs
```

## 安装

1. 浏览器装 Tampermonkey
2. 把 `userscript/loop-zhihu-flow.user.js` 整份导入（或新建脚本全部粘贴）
3. 打开任意知乎页：右下角 FAB「知」，`Ctrl+B` 召唤

## 和工作台一一对应

| 左轨 | B 站原壳 | 知乎里做什么 |
|------|----------|--------------|
| AI | AI 工作台 | 预处理规范化正文 → 后处理（Mermaid 图谱 / HTML 阅读页），多模型流式 |
| 书架 | 字幕库 | 采集抽屉、搜索筛选、作者文件夹、master–detail 阅读、抠取正文、导出 |
| 知识 | Knowledge | 划选锚点、追问树、IndexedDB 持久化 |
| 设置 | 设置 | Prompt / LLM / 外观（Catppuccin） / 快捷键，全部 master–detail |

## 页面怎么收

| 页面 | 操作 |
|------|------|
| 回答 / 专栏 / 想法 | 卡片「收入知环」；或打开后自动抠正文（默认同 B 站「打开视频自动抓字幕」） |
| 问题页 | 采集模式「可见卡片」，滚完加入书架 |
| 用户主页 | 扫描会自动走 回答 → 文章 → 想法 |
| 搜索 / 收藏夹 | 扫描当前列表 |

抠到正文后，若已配置并启用 LLM，会按 B 站同一套管线自动分析。

## 快捷键（默认可改）

| 组合 | 动作 |
|------|------|
| `Ctrl+B` | 召唤 / 隐藏 |
| `Ctrl+Alt+1` | 打开 AI 工作台 · 预处理 |
| `Ctrl+Alt+2` | 打开后处理产物 |
| `Ctrl+Alt+D` | 悬浮 / 贴边 |

S/M/L 宽度、拖标题、八向缩放、贴边吸附，与 B 站脚本同一套几何逻辑。

## 不要做什么

仓库里的 Hub / `bun start` / OpenCLI **可以忽略**。
