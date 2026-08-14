export const LEGACY_BODY_MARKER =
  "// ---- SubBatch maintained full-feature compatibility runtime ----";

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
  const adapterMark = "  // 知环 adapter";
  const bootAt = source.indexOf(boot);
  if (bootAt < 0) throw new Error("boot() not found — refuse to inject adapter");
  const nl = source.includes("\r\n") ? "\r\n" : "\n";
  const body = adapter.replace(/\r\n/g, "\n").replace(/\n/g, nl);
  const start = source.indexOf(adapterMark);
  if (start >= 0 && start < bootAt) {
    return source.slice(0, start) + body + nl + nl + source.slice(bootAt);
  }
  return source.replace(boot, `${body}${nl}${nl}${boot}`);
}
