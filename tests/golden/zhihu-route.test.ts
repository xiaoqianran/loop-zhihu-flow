import { describe, expect, it } from "vitest";

import {
  detectContext,
  extractBvid,
  extractUrlHints,
  firstNonEmptyStorageValue,
  resolveSessionItemId,
  resolveStableItemId,
  routeVideoKey,
  shouldAbortAiForZhihuNavigation,
  storageKeysFor,
} from "@subbatch/zhihu";

describe("Zhihu route package", () => {
  it("extracts answer / article / pin ids", () => {
    expect(
      extractBvid(
        "https://www.zhihu.com/question/1896143119566750416/answer/2052066169323104218",
      ),
    ).toBe("answer_2052066169323104218");
    expect(extractBvid("https://zhuanlan.zhihu.com/p/123456")).toBe(
      "article_123456",
    );
    expect(extractBvid("https://www.zhihu.com/pin/999")).toBe("pin_999");
    expect(extractBvid("answer_1")).toBe("answer_1");
    expect(extractBvid("https://www.bilibili.com/video/BV1Ab411c7mD")).toBe("");
  });

  it("detects page types", () => {
    expect(
      detectContext(
        "https://www.zhihu.com/question/1/answer/2",
      ).type,
    ).toBe("video");
    expect(detectContext("https://www.zhihu.com/question/1").type).toBe(
      "collection",
    );
    expect(detectContext("https://zhuanlan.zhihu.com/p/9").note).toBe(
      "zhuanlan",
    );
    expect(detectContext("https://www.zhihu.com/people/foo/answers").type).toBe(
      "user",
    );
    expect(detectContext("https://www.zhihu.com/people/foo").mid).toBe("foo");
    expect(detectContext("https://www.zhihu.com/collection/88").type).toBe(
      "favorite",
    );
    expect(
      detectContext("https://www.zhihu.com/search?q=hello").keyword,
    ).toBe("hello");
  });

  it("builds stable item keys and URL hints", () => {
    expect(routeVideoKey("answer_2", 1)).toBe("answer_2:P1");
    expect(
      extractUrlHints(
        "https://www.zhihu.com/question/10/answer/20",
      ).fromVideoPath,
    ).toBe(true);
  });

  it("keeps the last item when the question URL drops /answer/id", () => {
    expect(
      resolveStableItemId("https://www.zhihu.com/question/10", {
        transcriptId: "answer_20",
      }),
    ).toBe("answer_20");
    expect(
      resolveStableItemId("https://www.zhihu.com/question/10/answer/20"),
    ).toBe("answer_20");
  });

  it("does not treat question-page URL drop or another card as a new item", () => {
    expect(
      resolveSessionItemId({
        href: "https://www.zhihu.com/question/10",
        generationLive: true,
        sessionItemId: "answer_20",
        focusedCardId: "answer_99",
      }),
    ).toBe("answer_20");
    expect(
      resolveSessionItemId({
        href: "https://www.zhihu.com/question/10",
        captureItemId: "answer_20",
        focusedCardId: "answer_99",
      }),
    ).toBe("answer_20");
    expect(
      resolveSessionItemId({
        href: "https://www.zhihu.com/question/10",
        pinnedItemId: "answer_20",
        focusedCardId: "answer_99",
      }),
    ).toBe("answer_20");
  });

  it("only aborts AI when the URL explicitly names a different item", () => {
    const answerA = "https://www.zhihu.com/question/10/answer/20";
    const questionOnly = "https://www.zhihu.com/question/10";
    const answerB = "https://www.zhihu.com/question/10/answer/99";
    expect(
      shouldAbortAiForZhihuNavigation({
        prevHref: answerA,
        nextHref: questionOnly,
        lastItemKey: "answer_20:P1",
      }),
    ).toBe(false);
    expect(
      shouldAbortAiForZhihuNavigation({
        prevHref: answerA,
        nextHref: `${answerA}?utm=1`,
        lastItemKey: "answer_20:P1",
      }),
    ).toBe(false);
    expect(
      shouldAbortAiForZhihuNavigation({
        prevHref: questionOnly,
        nextHref: answerA,
        lastItemKey: "answer_20:P1",
      }),
    ).toBe(false);
    expect(
      shouldAbortAiForZhihuNavigation({
        prevHref: answerA,
        nextHref: answerB,
        lastItemKey: "answer_20:P1",
      }),
    ).toBe(true);
  });

  it("reads LLM profiles from both zhihuan and bili-subbatch storage keys", () => {
    expect(storageKeysFor("zhihuan-ai-profiles-v1")).toEqual([
      "zhihuan-ai-profiles-v1",
      "bili-subbatch-ai-profiles-v1",
    ]);
    expect(storageKeysFor("bili-subbatch-studio-model-v1")).toEqual([
      "bili-subbatch-studio-model-v1",
      "zhihuan-studio-model-v1",
    ]);
    expect(
      firstNonEmptyStorageValue(
        storageKeysFor("zhihuan-ai-profiles-v1"),
        (key) => (key.endsWith("ai-profiles-v1") ? '{"profiles":[]}' : ""),
      ),
    ).toBe('{"profiles":[]}');
  });
});
