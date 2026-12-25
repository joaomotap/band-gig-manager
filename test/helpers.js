import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "../src/app.js";
import { loadKeys } from "../src/auth.js";
import { openStore } from "../src/store.js";

export const KEY = "test-key-for-instinct-0000000001";
export const seedFile = fileURLToPath(new URL("../seed/gigs.json", import.meta.url));

export async function start(t, { now = () => new Date("2026-12-25T12:00:00Z") } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "gigs-"));
  const store = openStore({ dir, seedFile, now });
  const keys = loadKeys(`instinct:${KEY},other:another-test-key-000000000002`);
  const app = createApp({ store, keys, publicUrl: "https://gigs.test", now });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  t.after(() => {
    server.close();
    server.closeAllConnections();
    rmSync(dir, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.address().port}`;

  async function api(method, path, body, { key = KEY, raw } = {}) {
    const res = await fetch(`${base}/api/v1${path}`, {
      method,
      headers: {
        ...(key && { Authorization: `Bearer ${key}` }),
        ...((body || raw) && { "Content-Type": "application/json" }),
      },
      body: raw ?? (body && JSON.stringify(body)),
    });
    return { status: res.status, body: await res.json() };
  }
  const page = async (path = "/en", headers = {}) => (await fetch(base + path, { headers })).text();
  return { api, page, base, dir };
}

export const GIG = { date: "2027-03-13", time: "21:30", venue: "Sala Exemplo", city: "Braga" };
