import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";
import { loadKeys } from "./auth.js";
import { openStore } from "./store.js";

const root = fileURLToPath(new URL("..", import.meta.url));

const store = openStore({
  dir: process.env.DATA_DIR || `${root}data`,
  seedFile: `${root}seed/gigs.json`,
});
const app = createApp({
  store,
  keys: loadKeys(process.env.API_KEYS),
  publicUrl: (process.env.PUBLIC_URL || "https://gigs.albatroz.band").replace(/\/+$/, ""),
});

const port = Number(process.env.PORT) || 3000;
const server = app.listen(port, () => console.log(`Albatroz gigs listening on port ${port}`));

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
