import type { DocumentRecord, DocumentSummary, JobRecord, SessionInfo } from "./types";

async function req<T>(path: string, init?: RequestInit, acceptStatuses: number[] = []): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(text || `HTTP ${res.status}`);
  }
  if (!res.ok && !acceptStatuses.includes(res.status)) {
    const err = data as { error?: string; message?: string };
    throw new Error(err.error || err.message || `HTTP ${res.status}`);
  }
  return data as T;
}

export const api = {
  health: () => req<SessionInfo>("/api/health"),
  capture: (url: string) =>
    req<JobRecord>("/api/capture", { method: "POST", body: JSON.stringify({ url }) }, [400]),
  jobs: () => req<JobRecord[]>("/api/jobs"),
  job: (id: string) => req<JobRecord>(`/api/jobs/${id}`),
  docs: (q = "", type = "") => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (type) p.set("type", type);
    const qs = p.toString();
    return req<DocumentSummary[]>(`/api/docs${qs ? `?${qs}` : ""}`);
  },
  doc: (id: string) => req<DocumentRecord>(`/api/docs/${id}`),
  exportUrl: (id: string) => `/api/docs/${id}/export.md`,
};
