import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";
const { Store } = await import(pathToFileURL("D:/My2KProjects/cnb2api-panel/src/store.mjs").href);
const dir = mkdtempSync(join(tmpdir(), "cnbbig-"));
const store = new Store(join(dir, "data"), { allowLocal: true, logDir: join(dir, "logs") });
const ids = [];
for (let i = 0; i < 11; i++) ids.push(store.create({ name: "acct" + i, repo: `org/repo${i}`, endpoint: `https://ws${i}-9001.cnb.run`,
  pat: "pat-" + i + "x".repeat(40), proxyKey: "k-" + i + "y".repeat(40), registrationToken: "r".repeat(40) + i }).id);
const now = Date.now();
const diag = { messages: Array.from({ length: 64 }, (_, i) => ({ role: "user", index: i, chars: 900, preview: "p".repeat(80) })) };
const mk = (kind, i, extra = {}) => ({ id: randomUUID(), at: new Date(now - i * 1000).toISOString(), kind, accountId: ids[i % 11], status: 200, durationMs: 800, message: "m" + i, ...extra });
store.commit((s) => {
  s.hourly = Array.from({ length: 720 }, (_, h) => ({ at: new Date(Math.floor(now / 3600000) * 3600000 - h * 3600000).toISOString(), requests: 100, errors: 3, durationMs: 90000,
    accounts: Object.fromEntries(ids.map((id) => [id, 9])), tokenUsage: { prompt: 1e6, completion: 1e5, total: 1.1e6, cacheRead: 5e5, cacheCreate: 1e5 } }));
  s.logs = [
    ...Array.from({ length: 1000 }, (_, i) => mk("request", i, { initialMessage: "q".repeat(4000), requestDiagnostics: diag, path: "/v1/chat/completions", model: "m" })),
    ...Array.from({ length: 1000 }, (_, i) => mk("audit", i)),
    ...Array.from({ length: 1000 }, (_, i) => mk("health", i)),
  ];
});
const size = JSON.stringify(store.state.logs.filter((l) => l.kind === "request")).length;
console.log(`requests channel in memory: ${(size / 1048576).toFixed(1)} MB`);
const time = (label, f, n = 5) => { const t = process.hrtime.bigint(); for (let i = 0; i < n; i++) f(i); console.log(`${label}: ${(Number(process.hrtime.bigint() - t) / 1e6 / n).toFixed(1)} ms/commit`); };
time("patch (checkedAt only)", (i) => store.patch(ids[i % 11], { checkedAt: new Date().toISOString(), latencyMs: 100 + i }));
time("record(health)", (i) => store.record({ kind: "health", accountId: ids[i % 11], message: "h" + i }));
time("record(request, 10KB entry)", (i) => store.record({ kind: "request", accountId: ids[i % 11], status: 200, durationMs: 700, initialMessage: "q".repeat(4000), requestDiagnostics: diag }));
