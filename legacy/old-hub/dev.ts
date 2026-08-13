const hub = Bun.spawn(["bun", "--watch", "src/hub/index.ts"], {
  stdout: "inherit",
  stderr: "inherit",
});

const web = Bun.spawn(["bunx", "vite", "--config", "web/vite.config.ts"], {
  stdout: "inherit",
  stderr: "inherit",
});

function shutdown() {
  hub.kill();
  web.kill();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

await Promise.all([hub.exited, web.exited]);
