export {
  cuesToAiText,
  cuesToSrt,
  cuesToTxt,
  formatClock,
  formatSrtTimestamp,
  parseSeconds,
  toCues,
} from "@subbatch/core";
export type { RawSubtitleCue, SubtitleCue } from "@subbatch/core";

export function itemUrlFromId(id: string, questionId = ""): string {
  const match = String(id || "").match(/^(answer|article|pin)_(\d+)$/);
  if (!match) return "";
  if (match[1] === "article") return `https://zhuanlan.zhihu.com/p/${match[2]}`;
  if (match[1] === "pin") return `https://www.zhihu.com/pin/${match[2]}`;
  if (questionId) return `https://www.zhihu.com/question/${questionId}/answer/${match[2]}`;
  return `https://www.zhihu.com/answer/${match[2]}`;
}
