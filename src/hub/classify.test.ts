import { describe, expect, test } from "bun:test";
import { classifyUrl, documentIdFor } from "./classify.ts";

describe("classifyUrl", () => {
  test("accepts full answer url", () => {
    const r = classifyUrl("https://www.zhihu.com/question/1/answer/2?utm=x");
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.type).toBe("answer");
      expect(r.sourceId).toBe("2");
      expect(r.canonicalUrl).toBe("https://www.zhihu.com/question/1/answer/2");
    }
  });

  test("accepts bare answer url", () => {
    const r = classifyUrl("https://www.zhihu.com/answer/99");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.sourceId).toBe("99");
  });

  test("accepts article url", () => {
    const r = classifyUrl("https://zhuanlan.zhihu.com/p/2064435132841432230");
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.type).toBe("article");
      expect(r.sourceId).toBe("2064435132841432230");
    }
  });

  test("accepts question url as expand job", () => {
    const r = classifyUrl("https://www.zhihu.com/question/346513004");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.type).toBe("question");
  });

  test("accepts people homepage", () => {
    const r = classifyUrl("https://www.zhihu.com/people/bu-zhi-83-23-84/answers");
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.type).toBe("user");
      expect(r.sourceId).toBe("bu-zhi-83-23-84");
    }
  });

  test("rejects empty and unknown", () => {
    expect(classifyUrl("").ok).toBe(false);
    expect(classifyUrl("https://www.example.com/foo").ok).toBe(false);
  });
});

describe("documentIdFor", () => {
  test("is stable", () => {
    expect(documentIdFor("answer", "2")).toBe("ans_2");
    expect(documentIdFor("article", "9")).toBe("art_9");
  });
});
