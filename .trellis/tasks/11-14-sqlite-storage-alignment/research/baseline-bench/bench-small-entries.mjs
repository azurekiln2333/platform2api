import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
const root = "D:/My2KProjects/cnb2api-panel/src/";
const { Store } = await import(pathToFileURL(root + "store.mjs").href);
const dir = mkdtempSync(join(tmpdir(), "cnbbench-"));
const store = new Store(join(dir, "data"), { allowLocal: true, logDir: join(dir, "logs") });
const ids = [];
for (let i = 0; i < 11; i++) {
  const a = store.create({ name: "acct" + i, repo: `org/repo${i}`, endpoint: `https://ws${i}-9001.cnb.run`,
    pat: "pat-" + i + "x".repeat(40), proxyKey: "k-" + i + "y".repeat(40), registrationToken: "r".repeat(40) + i });
  ids.push(a.id);
}
// 30 days hourly with per-account split
const now = Date.now();
store.commit((s) => {
  s.hourly = [];
  for (let h = 0; h < 720; h++) s.hourly.push({ at: new Date(Math.floor(now / 3600000) * 3600000 - h * 3600000).toISOString(),
    requests: 100, errors: 3, durationMs: 90000, accounts: Object.fromEntries(ids.map((id) => [id, 9])), tokenUsage: { prompt: 1e6, completion: 1e5, total: 1.1e6, cacheRead: 5e5, cacheCreate: 1e5 } });
});
const body = "z".repeat(300);
for (let i = 0; i < 1000; i++) store.record({ kind: "request", accountId: ids[i % 11], status: 200, durationMs: 800, model: "m", path: "/v1/chat/completions", note: body });
for (let i = 0; i < 1000; i++) store.record({ kind: "audit", message: "x" + i, note: body });
for (let i = 0; i < 1000; i++) store.record({ kind: "health", accountId: ids[i % 11], message: "h" + i, note: body });
const ms = (f, n = 20) => { const t = process.hrtime.bigint(); for (let i = 0; i < n; i++) f(i); return Number(process.hrtime.bigint() - t) / 1e6 / n; };
const w = store.storage.write.bind(store.storage); let wt = 0n; store.storage.write = (ops) => { const t = process.hrtime.bigint(); w(ops); wt += process.hrtime.bigint() - t; };
const dd = store.documents.bind(store); let dt = 0n; store.documents = (s) => { const t = process.hrtime.bigint(); const r = dd(s); dt += process.hrtime.bigint() - t; return r; };
console.log("logs in memory:", store.state.logs.length, " hourly:", store.state.hourly.length);
console.log("structuredClone(state) ms:", ms(() => structuredClone(store.state)).toFixed(2));
console.log("documents(state) ms:", ms(() => dd(store.state)).toFixed(2));
const sizes = Object.entries(dd(store.state)).map(([k, v]) => `${k}=${(v.length / 1024).toFixed(0)}KB`).join(" ");
console.log("document sizes:", sizes);
wt = 0n; dt = 0n;
const N = 50;
const patchMs = ms((i) => store.patch(ids[i % 11], { checkedAt: new Date().toISOString(), latencyMs: 100 + i }), N);
console.log(`patch() total ms/commit: ${patchMs.toFixed(2)}  (of which storage.write ${(Number(wt) / 1e6 / N).toFixed(2)}, documents ${(Number(dt) / 1e6 / N).toFixed(2)})`);
wt = 0n; dt = 0n;
const recMs = ms((i) => store.record({ kind: "health", accountId: ids[i % 11], message: "m" + i, note: body }), N);
console.log(`record(health) total ms/commit: ${recMs.toFixed(2)}  (storage.write ${(Number(wt) / 1e6 / N).toFixed(2)}, documents ${(Number(dt) / 1e6 / N).toFixed(2)})`);
wt = 0n; dt = 0n;
const reqMs = ms((i) => store.record({ kind: "request", accountId: ids[i % 11], status: 200, durationMs: 700, note: body }), N);
console.log(`record(request) total ms/commit: ${reqMs.toFixed(2)}  (storage.write ${(Number(wt) / 1e6 / N).toFixed(2)}, documents ${(Number(dt) / 1e6 / N).toFixed(2)})`);
