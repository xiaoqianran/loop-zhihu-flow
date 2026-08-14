import { describe, expect, it } from "vitest";

import {
  compactSession,
  pickSessionsToEvict,
  sessionCacheIsComplete,
  sessionCacheKey,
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
});
