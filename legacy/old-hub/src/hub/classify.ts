import type { ClassifyError, ClassifyResult } from "./types.ts";

const RE_ANSWER = /zhihu\.com\/question\/(\d+)\/answer\/(\d+)/i;
const RE_BARE_ANSWER = /zhihu\.com\/answer\/(\d+)/i;
const RE_ARTICLE = /zhuanlan\.zhihu\.com\/p\/(\d+)/i;
const RE_PIN = /zhihu\.com\/pin\/(\d+)/i;
const RE_QUESTION = /zhihu\.com\/question\/(\d+)/i;
const RE_PEOPLE = /zhihu\.com\/people\/([^/?#]+)/i;

export function classifyUrl(raw: string): ClassifyResult | ClassifyError {
  const url = String(raw || "").trim();
  if (!url) {
    return {
      ok: false,
      code: "empty",
      message: "还没有链接。",
      hint: "粘贴一条知乎回答或专栏文章的地址。",
    };
  }

  const answer = url.match(RE_ANSWER);
  if (answer) {
    return {
      ok: true,
      type: "answer",
      sourceId: answer[2],
      canonicalUrl: `https://www.zhihu.com/question/${answer[1]}/answer/${answer[2]}`,
    };
  }

  const bare = url.match(RE_BARE_ANSWER);
  if (bare) {
    return {
      ok: true,
      type: "answer",
      sourceId: bare[1],
      canonicalUrl: `https://www.zhihu.com/answer/${bare[1]}`,
    };
  }

  const article = url.match(RE_ARTICLE);
  if (article) {
    return {
      ok: true,
      type: "article",
      sourceId: article[1],
      canonicalUrl: `https://zhuanlan.zhihu.com/p/${article[1]}`,
    };
  }

  const pin = url.match(RE_PIN);
  if (pin) {
    return {
      ok: true,
      type: "pin",
      sourceId: pin[1],
      canonicalUrl: `https://www.zhihu.com/pin/${pin[1]}`,
    };
  }

  const people = url.match(RE_PEOPLE);
  if (people) {
    return {
      ok: true,
      type: "user",
      sourceId: decodeURIComponent(people[1]),
      canonicalUrl: `https://www.zhihu.com/people/${decodeURIComponent(people[1])}`,
    };
  }

  const question = url.match(RE_QUESTION);
  if (question) {
    return {
      ok: true,
      type: "question",
      sourceId: question[1],
      canonicalUrl: `https://www.zhihu.com/question/${question[1]}`,
    };
  }

  return {
    ok: false,
    code: "unsupported",
    message: "现在还不认识这个链接。",
    hint: "支持回答、专栏、想法、问题页和用户主页。",
  };
}

export function documentIdFor(type: "answer" | "article" | "pin", sourceId: string): string {
  if (type === "article") return `art_${sourceId}`;
  if (type === "pin") return `pin_${sourceId}`;
  return `ans_${sourceId}`;
}
