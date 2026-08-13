import { existsSync } from "node:fs";
import { join } from "node:path";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { serveStatic } from "hono/bun";
import { classifyUrl } from "./classify.ts";
import { enqueueCapture } from "./capture.ts";
import { Store } from "./store.ts";
import type { ExtractedPayload, SessionInfo } from "./types.ts";

const PREFERRED_PORT = Number(process.env.LOOP_ZHIHU_PORT || 7788);
const store = new Store();
const app = new Hono();
let boundPort = PREFERRED_PORT;

app.use(
  "/api/*",
  cors({
    origin: (origin) => {
      if (!origin) return "*";
      if (/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)) return origin;
      return `http://127.0.0.1:${boundPort}`;
    },
    allowMethods: ["GET", "POST", "OPTIONS"],
    allowHeaders: ["Content-Type"],
  }),
);

app.get("/api/health", (c) => {
  const body: SessionInfo = {
    hub: { ok: true, port: boundPort, docs: store.countDocs() },
    collector: "dom",
  };
  return c.json(body);
});

app.post("/api/classify", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  return c.json(classifyUrl(String((body as { url?: string }).url || "")));
});

app.post("/api/capture", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as ExtractedPayload & { url?: string };
  const url = String(body.url || "");
  const hasBody = Boolean(String(body.content || body.contentHtml || "").trim());
  try {
    const job = enqueueCapture(store, url, hasBody ? body : undefined);
    const code = job.status === "failed" ? 400 : job.status === "done" ? 200 : 202;
    return c.json(job, code);
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : String(err) },
      400,
    );
  }
});

app.get("/api/jobs", (c) => {
  const waiting = c.req.query("status") === "waiting";
  if (waiting) return c.json(store.listWaiting(80));
  const limit = Number(c.req.query("limit") || 40);
  return c.json(store.listJobs(Math.min(Math.max(limit, 1), 200)));
});

app.get("/api/jobs/:id", (c) => {
  const job = store.getJob(c.req.param("id"));
  if (!job) return c.json({ error: "任务不存在" }, 404);
  return c.json(job);
});

app.get("/api/docs", (c) => {
  const q = (c.req.query("q") || "").trim().toLowerCase();
  const type = c.req.query("type");
  let list = store.listDocs(200);
  if (type === "answer" || type === "article" || type === "pin") {
    list = list.filter((d) => d.type === type);
  }
  if (q) {
    list = list.filter((d) =>
      [d.title, d.author, d.excerpt, d.url].join("\n").toLowerCase().includes(q),
    );
  }
  return c.json(list);
});

app.get("/api/docs/:id", (c) => {
  const doc = store.getDoc(c.req.param("id"));
  if (!doc) return c.json({ error: "文档不存在" }, 404);
  return c.json(doc);
});

app.get("/api/docs/:id/export.md", (c) => {
  const doc = store.getDoc(c.req.param("id"));
  if (!doc) return c.json({ error: "文档不存在" }, 404);
  const safe = doc.title.replace(/[\\/:*?"<>|]/g, "_").slice(0, 80) || doc.id;
  return new Response(doc.contentMd, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${encodeURIComponent(safe)}.md"`,
    },
  });
});

app.get("/api/docs/:id/files/*", async (c) => {
  const id = c.req.param("id");
  const rel = c.req.path.replace(`/api/docs/${id}/files/`, "");
  if (!rel || rel.includes("..") || rel.includes("\\")) {
    return c.json({ error: "非法路径" }, 400);
  }
  const abs = join(store.docDir(id), rel);
  if (!abs.startsWith(store.docDir(id)) || !existsSync(abs)) {
    return c.notFound();
  }
  return new Response(Bun.file(abs));
});

const webDir = [
  join(process.cwd(), "dist", "web"),
  join(import.meta.dir, "../../dist/web"),
].find((p) => existsSync(join(p, "index.html")));

if (webDir) {
  app.use("/*", serveStatic({ root: webDir }));
  app.get("*", async (c) => {
    if (c.req.path.startsWith("/api/")) return c.notFound();
    return c.html(await Bun.file(join(webDir, "index.html")).text());
  });
} else {
  app.get("/", (c) =>
    c.text("Loop Zhihu Hub is running. Build the UI with `bun run build`, or use `bun run dev`."),
  );
}

function start(port: number): number {
  try {
    Bun.serve({ port, fetch: app.fetch, idleTimeout: 255 });
    return port;
  } catch (err) {
    if (port === 7788) {
      console.warn("7788 被占用，改用 7789");
      return start(7789);
    }
    throw err;
  }
}

boundPort = start(PREFERRED_PORT);
console.log(`知环 Hub  http://127.0.0.1:${boundPort}  · 采集只走页面 DOM`);
