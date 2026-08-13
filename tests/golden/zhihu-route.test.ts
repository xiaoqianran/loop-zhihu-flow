import { describe, expect, it } from "vitest";

import {
  detectContext,
  extractBvid,
  extractUrlHints,
  resolveStableItemId,
  routeVideoKey,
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
});
