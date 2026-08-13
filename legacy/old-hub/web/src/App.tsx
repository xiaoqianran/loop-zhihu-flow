import { useCallback, useEffect, useMemo, useState } from "react";
import { marked } from "marked";
import DOMPurify from "dompurify";
import { api } from "./api";
import type { DocumentRecord, DocumentSummary, JobRecord, SessionInfo } from "./types";

type View = "capture" | "library" | "reader";

const SAMPLES = [
  {
    label: "回答示例",
    url: "https://www.zhihu.com/question/346513004/answer/2032519121804509749",
  },
  {
    label: "文章示例",
    url: "https://zhuanlan.zhihu.com/p/2064435132841432230",
  },
];

function parseHash(): { view: View; docId: string } {
  const h = location.hash.replace(/^#/, "") || "/";
  const doc = h.match(/^\/doc\/([^/]+)/);
  if (doc) return { view: "reader", docId: decodeURIComponent(doc[1]) };
  if (h.startsWith("/library")) return { view: "library", docId: "" };
  return { view: "capture", docId: "" };
}

function fmtTime(v?: string | null): string {
  if (!v) return "—";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  return d.toLocaleString("zh-CN", { hour12: false });
}

function typeLabel(t: string | null): string {
  if (t === "answer") return "回答";
  if (t === "article") return "文章";
  if (t === "pin") return "想法";
  if (t === "user") return "主页";
  if (t === "question") return "问题";
  return "未知";
}

export default function App() {
  const [route, setRoute] = useState(parseHash);
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [sessionErr, setSessionErr] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState("");
  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const [docs, setDocs] = useState<DocumentSummary[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [doc, setDoc] = useState<DocumentRecord | null>(null);
  const [docErr, setDocErr] = useState("");

  const go = useCallback((view: View, docId = "") => {
    const hash = view === "reader" && docId ? `#/doc/${encodeURIComponent(docId)}` : view === "library" ? "#/library" : "#/";
    location.hash = hash;
    setRoute({ view, docId });
  }, []);

  useEffect(() => {
    const onHash = () => setRoute(parseHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      setSessionErr("");
      setSession(await api.health());
    } catch (e) {
      setSession(null);
      setSessionErr(e instanceof Error ? e.message : String(e));
    }
  }, []);

  const refreshJobs = useCallback(async () => {
    setJobs(await api.jobs());
  }, []);

  const refreshDocs = useCallback(async () => {
    setDocs(await api.docs(query, filter));
  }, [query, filter]);

  useEffect(() => {
    void refreshSession();
    void refreshJobs();
    void refreshDocs();
  }, [refreshSession, refreshJobs, refreshDocs]);

  useEffect(() => {
    const t = setInterval(() => {
      void refreshJobs();
    }, 2500);
    return () => clearInterval(t);
  }, [refreshJobs, refreshSession, session]);

  useEffect(() => {
    if (route.view !== "reader" || !route.docId) {
      setDoc(null);
      return;
    }
    setDocErr("");
    api
      .doc(route.docId)
      .then(setDoc)
      .catch((e) => setDocErr(e instanceof Error ? e.message : String(e)));
  }, [route]);

  const active = jobs.find((j) => j.status === "queued" || j.status === "running") || jobs[0] || null;

  async function onCapture(nextUrl = url) {
    const target = nextUrl.trim();
    if (!target) {
      setBanner("先粘贴一条知乎回答或专栏文章链接。");
      return;
    }
    setBusy(true);
    setBanner("");
    try {
      const job = await api.capture(target);
      setJobs((prev) => [job, ...prev.filter((j) => j.id !== job.id)]);
      if (job.status === "failed") {
        setBanner(job.error || "无法采集");
      } else if (job.status === "waiting") {
        setBanner(job.hint || "请打开知乎页，用油猴从 DOM 收取。");
      } else if (job.status === "done") {
        setBanner(job.hint || "已收入书架");
        await refreshDocs();
        if (job.documentId) go("reader", job.documentId);
      } else {
        setBanner(job.hint || "已加入队列");
        for (let i = 0; i < 60; i++) {
          await new Promise((r) => setTimeout(r, 1000));
          const live = await api.job(job.id);
          setJobs((prev) => [live, ...prev.filter((j) => j.id !== live.id)]);
          if (live.status === "done") {
            setBanner(live.hint || "已收入书架");
            await refreshDocs();
            if (live.documentId) go("reader", live.documentId);
            break;
          }
          if (live.status === "failed") {
            setBanner(live.error || "采集失败");
            break;
          }
        }
      }
    } catch (e) {
      setBanner(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }



  const html = useMemo(() => {
    if (!doc) return "";
    const rewritten = doc.contentMd.replace(
      /(!\[[^\]]*]\()(?:\.\/)?(images\/[^)]+)(\))/g,
      `$1/api/docs/${doc.id}/files/$2$3`,
    );
    return DOMPurify.sanitize(marked.parse(rewritten, { async: false }) as string);
  }, [doc]);

  return (
    <div className="app">
      <aside className="rail" aria-label="主导航">
        <div className="brand">
          <span className="mark" aria-hidden="true" />
          <div>
            <strong>知环</strong>
            <span>Loop Zhihu</span>
          </div>
        </div>
        <nav>
          <button className={route.view === "capture" ? "on" : ""} onClick={() => go("capture")}>
            收一篇
          </button>
          <button className={route.view === "library" ? "on" : ""} onClick={() => go("library")}>
            书架
            <em>{session?.hub.docs ?? docs.length}</em>
          </button>
        </nav>
        <SessionChip session={session} error={sessionErr} onRefresh={() => void refreshSession()} />
        <p className="fine">采集只走知乎页 DOM。油猴点「收进书架」，Hub 只负责存。</p>
      </aside>

      <main>
        {banner ? (
          <div className="banner" role="status">
            {banner}
            <button type="button" onClick={() => setBanner("")} aria-label="关闭提示">
              ×
            </button>
          </div>
        ) : null}

        {route.view === "capture" ? (
          <section className="hero">
            <p className="eyebrow">本地书架 · 不经过云</p>
            <h1>把一篇知乎，收进自己的书架</h1>
            <p className="lede">
              正文只从你正在看的知乎页抠。点卡片「收进书架」，或主页用「主页全收」。这里贴链接只会生成待办，不会再调 OpenCLI。
            </p>
            <form
              className="composer"
              onSubmit={(e) => {
                e.preventDefault();
                void onCapture();
              }}
            >
              <label className="sr" htmlFor="url">
                知乎链接
              </label>
              <input
                id="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://www.zhihu.com/question/…/answer/… 或 zhuanlan.zhihu.com/p/…"
                autoFocus
                spellCheck={false}
              />
              <button type="submit" className="primary" disabled={busy}>
                {busy ? "记下待办…" : "去知乎页收"}
              </button>
            </form>
            <div className="samples">
              {SAMPLES.map((s) => (
                <button key={s.url} type="button" onClick={() => setUrl(s.url)}>
                  {s.label}
                </button>
              ))}
            </div>
            <JobCard job={active} onOpen={(id) => go("reader", id)} />
          </section>
        ) : null}

        {route.view === "library" ? (
          <section className="library">
            <header className="toolbar">
              <h1>书架</h1>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜标题、作者、摘要"
                aria-label="搜索书架"
              />
              <div className="seg" role="group" aria-label="类型">
                {[
                  ["", "全部"],
                  ["answer", "回答"],
                  ["article", "文章"],
                ].map(([v, label]) => (
                  <button key={v} className={filter === v ? "on" : ""} onClick={() => setFilter(v)}>
                    {label}
                  </button>
                ))}
              </div>
            </header>
            {docs.length === 0 ? (
              <div className="empty">
                <h2>书架还是空的</h2>
                <p>先去「收一篇」，贴一条你正在看的回答或文章。</p>
                <button className="primary" onClick={() => go("capture")}>
                  去收一篇
                </button>
              </div>
            ) : (
              <ul className="cards">
                {docs.map((d) => (
                  <li key={d.id}>
                    <button className="card" onClick={() => go("reader", d.id)}>
                      <div className="meta">
                        <span className={`pill ${d.type}`}>{typeLabel(d.type)}</span>
                        <span>{d.author || "匿名"}</span>
                        <time>{fmtTime(d.capturedAt)}</time>
                      </div>
                      <h2>{d.title}</h2>
                      <p>{d.excerpt}</p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : null}

        {route.view === "reader" ? (
          <section className="reader">
            {docErr ? <div className="empty error">{docErr}</div> : null}
            {!doc && !docErr ? <div className="empty">正在打开…</div> : null}
            {doc ? (
              <>
                <header className="reader-bar">
                  <button className="ghost" onClick={() => go("library")}>
                    ← 书架
                  </button>
                  <span className={`pill ${doc.type}`}>{typeLabel(doc.type)}</span>
                  <a href={doc.url} target="_blank" rel="noreferrer">
                    原文
                  </a>
                  <a href={api.exportUrl(doc.id)}>下载 Markdown</a>
                </header>
                <article className="prose" dangerouslySetInnerHTML={{ __html: html }} />
              </>
            ) : null}
          </section>
        ) : null}
      </main>
    </div>
  );
}

function SessionChip({
  session,
  error,
  onRefresh,
}: {
  session: SessionInfo | null;
  error: string;
  onRefresh: () => void;
}) {
  if (error) {
    return (
      <div className="session bad">
        <strong>Hub 未连上</strong>
        <span>{error}</span>
        <button type="button" onClick={onRefresh}>
          重试
        </button>
      </div>
    );
  }
  if (!session) {
    return (
      <div className="session">
        <strong>正在连接 Hub</strong>
        <span>本机书架服务</span>
      </div>
    );
  }
  return (
    <div className="session ok">
      <strong>采集：当前页 DOM</strong>
      <span>
        端口 {session.hub.port} · 已收 {session.hub.docs} 篇 · 不走 OpenCLI
      </span>
      <button type="button" onClick={onRefresh}>
        刷新
      </button>
    </div>
  );
}

function JobCard({ job, onOpen }: { job: JobRecord | null; onOpen: (id: string) => void }) {
  if (!job) {
    return (
      <div className="job muted">
        <h2>最近任务</h2>
        <p>还没有采集过。收成功后，进度会显示在这里。</p>
      </div>
    );
  }
  return (
    <div className={`job ${job.status}`}>
      <h2>最近任务 · {statusLabel(job.status)}</h2>
      <p className="url">{job.url}</p>
      <p>{job.error || job.hint || "—"}</p>
      {job.documentId ? (
        <button type="button" className="ghost" onClick={() => onOpen(job.documentId!)}>
          打开这篇
        </button>
      ) : null}
    </div>
  );
}

function statusLabel(s: string): string {
  if (s === "queued") return "排队";
  if (s === "waiting") return "等你打开知乎页";
  if (s === "running") return "采集中";
  if (s === "done") return "完成";
  if (s === "failed") return "失败";
  return s;
}
