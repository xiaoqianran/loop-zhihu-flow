import { describe, expect, it } from "vitest";

import {
  catalogKey,
  catalogStatusLabel,
  clampQueueConcurrency,
  enqueueCatalogId,
  isCurrentCatalogEntry,
  takeQueueBatch,
  upsertCatalogEntry,
} from "@subbatch/zhihu";

describe("discovered post catalog", () => {
  it("keeps first-seen order and does not drop an older title on later scrolls", () => {
    let list = upsertCatalogEntry([], { id: "answer_1", title: "第一篇" });
    list = upsertCatalogEntry(list, { id: "answer_2", title: "第二篇" });
    list = upsertCatalogEntry(list, { id: "answer_1", title: "第一篇（展开后）" });
    expect(list.map((entry) => entry.id)).toEqual(["answer_1", "answer_2"]);
    expect(list[0]?.title).toBe("第一篇（展开后）");
    expect(catalogKey("answer_2")).toBe("answer_2:P1");
  });

  it("queues each id once and hands out a concurrency-limited batch", () => {
    let queue = enqueueCatalogId([], "answer_1");
    queue = enqueueCatalogId(queue, "answer_1");
    queue = enqueueCatalogId(queue, "answer_2");
    queue = enqueueCatalogId(queue, "answer_3");
    expect(queue).toEqual(["answer_1", "answer_2", "answer_3"]);
    expect(takeQueueBatch(queue, 1, 2)).toEqual({
      take: ["answer_1"],
      rest: ["answer_2", "answer_3"],
    });
    expect(clampQueueConcurrency(99)).toBe(10);
    expect(clampQueueConcurrency("nope")).toBe(10);
    expect(clampQueueConcurrency("nope", 6)).toBe(6);
    expect(catalogStatusLabel("queued")).toBe("排队");
  });

  it("lights the catalog row that 知环显示 is currently bound to", () => {
    expect(isCurrentCatalogEntry("answer_9", "answer_9:P1")).toBe(true);
    expect(isCurrentCatalogEntry("answer_9", "answer_8:P1")).toBe(false);
    expect(isCurrentCatalogEntry("answer_9", "answer_9")).toBe(true);
  });
});
