export const LEGACY_BODY_MARKER =
  "// ---- SubBatch maintained full-feature compatibility runtime ----";

export const ZHIHU_ADAPTER_START = "  // ---- loop-zhihu adapter:start ----";
export const ZHIHU_ADAPTER_END = "  // ---- loop-zhihu adapter:end ----";

export const DIST_USERSCRIPT_RELATIVE = "dist/userscript/loop-zhihu-flow.user.js";

export function stripUserscriptMetadata(source: string): string {
  const closingMarker = "// ==/UserScript==";
  const markerIndex = source.indexOf(closingMarker);
  if (markerIndex < 0) throw new Error("Legacy metadata closing marker not found");
  let bodyStart = markerIndex + closingMarker.length;
  if (source.startsWith("\r\n", bodyStart)) bodyStart += 2;
  else if (source.startsWith("\n", bodyStart)) bodyStart += 1;
  return source.slice(bodyStart);
}

export function extractMaintainedBody(userscript: string): string {
  const lfMarker = `${LEGACY_BODY_MARKER}\n`;
  const crlfMarker = `${LEGACY_BODY_MARKER}\r\n`;
  const crlfIndex = userscript.indexOf(crlfMarker);
  if (crlfIndex >= 0) return userscript.slice(crlfIndex + crlfMarker.length);
  const lfIndex = userscript.indexOf(lfMarker);
  if (lfIndex >= 0) return userscript.slice(lfIndex + lfMarker.length);
  if (userscript.includes("// ==/UserScript==")) return stripUserscriptMetadata(userscript);
  return userscript;
}

export function spliceZhihuAdapter(source: string, adapter: string): string {
  const boot = "  function boot() {";
  const bootAt = source.indexOf(boot);
  if (bootAt < 0) throw new Error("boot() not found — refuse to inject adapter");

  const nl = source.includes("\r\n") ? "\r\n" : "\n";
  const body = adapter.replace(/\r\n/g, "\n").replace(/\n/g, nl).trimEnd();
  const block = [ZHIHU_ADAPTER_START, body, ZHIHU_ADAPTER_END].join(nl);
  const start = source.indexOf(ZHIHU_ADAPTER_START);
  const end = source.indexOf(ZHIHU_ADAPTER_END);

  if ((start >= 0) !== (end >= 0)) {
    throw new Error("Incomplete Zhihu adapter markers in maintained source");
  }
  if (start >= 0 && end >= 0) {
    if (end < start || start > bootAt) {
      throw new Error("Invalid Zhihu adapter block position");
    }
    return source.slice(0, start) + block + source.slice(end + ZHIHU_ADAPTER_END.length);
  }
  if (source.includes("  // 知环 adapter")) {
    throw new Error("Maintained source still contains an unmarked legacy adapter block");
  }
  return source.replace(boot, `${block}${nl}${nl}${boot}`);
}