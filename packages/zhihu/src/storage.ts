/** Zhihu and Bili SubBatch used different GM/localStorage prefixes. Read both. */
export function storageKeysFor(key: string): string[] {
  const k = String(key || "");
  if (!k) return [];
  const keys = [k];
  if (k.startsWith("zhihuan-")) keys.push(`bili-subbatch-${k.slice("zhihuan-".length)}`);
  if (k.startsWith("bili-subbatch-")) keys.push(`zhihuan-${k.slice("bili-subbatch-".length)}`);
  return [...new Set(keys)];
}

export function firstNonEmptyStorageValue(
  keys: string[],
  read: (key: string) => unknown,
): unknown {
  for (const key of keys) {
    try {
      const value = read(key);
      if (value != null && value !== "") return value;
    } catch {
      /* try next */
    }
  }
  return null;
}
