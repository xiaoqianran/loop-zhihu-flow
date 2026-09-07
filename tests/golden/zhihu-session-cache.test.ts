import { describe, expect, it } from "vitest";

import {
  compactSession,
  patchPreprocessProgress,
  pickSessionsToEvict,
  sessionCacheIsComplete,
  sessionCacheKey,
  sessionHasResult,
} from "@subbatch/zhihu";

describe("per-item session cache allocation", () => {
  it("keeps a complete preprocess+postprocess snapshot under budget", () => {
    const session = compactSession({
      key: "answer_1:P1",
      preprocessText: "规范化稿",
      preprocessEnabled: true,
      runs: [
        {
          id: "1",
          taskId: "mmd",
          profileId: "p",
          promptId: "builtin-mermaid-learning-map",
          promptName: "图谱",
          modelName: "demo",
          raw: "x".repeat(200_000),
          status: "done",
          statusText: "ok",
        },
        {
          id: "2",
          taskId: "html",
          profileId: "p",
          promptId: "builtin-html-reading-folio",
          promptName: "阅读页",
          modelName: "demo",
          raw: "y".repeat(200_000),
          status: "done",
          statusText: "ok",
        },
      ],
      budget: 20_000,
    });
    expect(sessionCacheKey("answer_1:P1")).toBe("zhf-session:answer_1:P1");
    expect(sessionCacheIsComplete(session)).toBe(true);
    expect(session.runs[0]!.raw.length + session.runs[1]!.raw.length).toBeLessThan(30_000);
  });

  it("evicts oldest sessions first and never drops the live item", () => {
    expect(
      pickSessionsToEvict(
        [
          { key: "a", updatedAt: 1 },
          { key: "b", updatedAt: 2 },
          { key: "live", updatedAt: 0 },
        ],
        2,
        ["live"],
      ),
    ).toEqual(["a"]);
  });

  it("uses one result rule for live Map sessions and persisted sessions", () => {
    const runs = new Map([
      ["a", { status: "running", raw: "" }],
      ["b", { status: "running", raw: "已有流式结果" }],
    ]);
    expect(sessionHasResult(["a", "b"], runs)).toBe(true);
    expect(sessionHasResult(["a"], runs)).toBe(false);
    expect(sessionHasResult([], runs)).toBe(false);
  });

  it("patches preprocess progress without losing prior chunk state", () => {
    const first = patchPreprocessProgress(null, {
      busy: true,
      stage: "preprocess",
      statusText: "1/3",
      completedChunks: 1,
      totalChunks: 3,
      raw: "draft",
    });
    const second = patchPreprocessProgress(first, {
      busy: false,
      status: "done",
      stage: "done",
      statusText: "完成",
      text: "final",
    });
    expect(second).toEqual({
      busy: false,
      status: "done",
      statusText: "完成",
      stage: "done",
      completedChunks: 1,
      totalChunks: 3,
      raw: "draft",
      text: "final",
    });
    expect(first.busy).toBe(true);
    expect(first.text).toBeUndefined();
  });
});
