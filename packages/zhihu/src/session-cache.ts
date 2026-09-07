export const SESSION_CACHE_PREFIX = "zhf-session:";
export const SESSION_MEMORY_CAP = 24;
export const SESSION_PERSIST_CAP = 24;
export const SESSION_RUN_CHAR_BUDGET = 180_000;

export interface CompactRun {
  id: string;
  taskId: string;
  profileId: string;
  promptId: string;
  promptName: string;
  modelName: string;
  raw: string;
  status: string;
  statusText: string;
}

export interface CompactSession {
  key: string;
  updatedAt: number;
  preprocessText: string;
  preprocessEnabled: boolean;
  inputView: string;
  activeRunId: string;
  activeTaskId: string;
  runs: CompactRun[];
}

export interface SessionRunLike {
  status?: string;
  raw?: string;
}

export interface SessionRunLookup {
  get(id: string): SessionRunLike | null | undefined;
}

export interface PreprocessProgress {
  busy: boolean;
  status: string;
  statusText: string;
  stage: string;
  completedChunks?: number;
  totalChunks?: number;
  raw?: string;
  text?: string;
}

export function sessionCacheKey(itemKey: string): string {
  return `${SESSION_CACHE_PREFIX}${String(itemKey || "").trim()}`;
}

export function compactSession(input: {
  key: string;
  preprocessText?: string;
  preprocessEnabled?: boolean;
  inputView?: string;
  activeRunId?: string;
  activeTaskId?: string;
  runs: CompactRun[];
  budget?: number;
}): CompactSession {
  const budget = input.budget ?? SESSION_RUN_CHAR_BUDGET;
  const runs = (input.runs || []).map((run) => ({
    ...run,
    raw: String(run.raw || ""),
  }));
  const total = runs.reduce((sum, run) => sum + run.raw.length, 0);
  if (total > budget && total > 0) {
    const scale = budget / total;
    for (const run of runs) {
      const keep = Math.max(2000, Math.floor(run.raw.length * scale));
      if (run.raw.length > keep) run.raw = `${run.raw.slice(0, keep)}\n\n…(缓存截断)`;
    }
  }
  return {
    key: String(input.key || ""),
    updatedAt: Date.now(),
    preprocessText: String(input.preprocessText || ""),
    preprocessEnabled: !!input.preprocessEnabled,
    inputView: input.inputView || "raw",
    activeRunId: String(input.activeRunId || ""),
    activeTaskId: String(input.activeTaskId || ""),
    runs,
  };
}

export function sessionCacheIsComplete(
  session: CompactSession | null | undefined,
): boolean {
  if (!session?.runs?.length) return false;
  return session.runs.some(sessionRunHasResult);
}

export function sessionRunHasResult(
  run: SessionRunLike | null | undefined,
): boolean {
  return !!run && (
    run.status === "done"
    || String(run.raw || "").trim().length > 0
  );
}

export function sessionHasResult(
  runOrder: readonly string[] | null | undefined,
  runs: SessionRunLookup | null | undefined,
): boolean {
  if (!runs) return false;
  return (runOrder || []).some((id) => sessionRunHasResult(runs.get(id)));
}

export function patchPreprocessProgress(
  current: Partial<PreprocessProgress> | null | undefined,
  patch: Partial<PreprocessProgress>,
): PreprocessProgress {
  const prev = current || {};
  const next: PreprocessProgress = {
    ...prev,
    busy: patch.busy != null ? !!patch.busy : !!prev.busy,
    status: patch.status || prev.status || "running",
    statusText: patch.statusText || prev.statusText || "",
    stage: patch.stage || prev.stage || "",
  };
  if (patch.completedChunks != null) next.completedChunks = patch.completedChunks;
  else if (prev.completedChunks != null) next.completedChunks = prev.completedChunks;
  if (patch.totalChunks != null) next.totalChunks = patch.totalChunks;
  else if (prev.totalChunks != null) next.totalChunks = prev.totalChunks;
  if (patch.raw !== undefined) next.raw = patch.raw;
  else if (prev.raw !== undefined) next.raw = prev.raw;
  if (patch.text !== undefined) next.text = patch.text;
  else if (prev.text !== undefined) next.text = prev.text;
  return next;
}

export function pickSessionsToEvict(
  items: Array<{ key: string; updatedAt: number }>,
  cap: number,
  keepKeys: string[] = [],
): string[] {
  const keep = new Set(keepKeys.filter(Boolean));
  const overflow = items.length - cap;
  if (overflow <= 0) return [];
  return items
    .filter((item) => !keep.has(item.key))
    .sort((a, b) => a.updatedAt - b.updatedAt)
    .slice(0, overflow)
    .map((item) => item.key);
}
