import { describe, expect, test } from "bun:test";
import { ingestExtracted } from "./capture.ts";

describe("ingestExtracted", () => {
  test("builds markdown from DOM payload", () => {
    const doc = ingestExtracted(
      {
        url: "https://www.zhihu.com/question/1/answer/2",
        title: "问题标题",
        author: "答主",
        content: "第一段\n\n第二段",
        votes: 10,
        type: "answer",
      },
      "",
    );
    expect(doc.id).toBe("ans_2");
    expect(doc.type).toBe("answer");
    expect(doc.contentMd).toContain("问题标题");
    expect(doc.contentMd).toContain("第一段");
    expect(doc.author).toBe("答主");
  });
});
