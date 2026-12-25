import express from "express";
import { fileURLToPath } from "node:url";
import { apiRouter } from "./api.js";
import { LANGS } from "./i18n.js";
import { renderPage } from "./page.js";

const publicDir = fileURLToPath(new URL("../public", import.meta.url));

export function createApp({ store, keys, publicUrl, now = () => new Date() }) {
  const app = express();
  app.set("trust proxy", 1);
  app.disable("x-powered-by");

  app.use((req, res, next) => {
    res.set({
      // The page has no scripts. Posters may come from any https address.
      "Content-Security-Policy":
        "default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self' https:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Strict-Transport-Security": "max-age=31536000",
      "X-Content-Type-Options": "nosniff",
    });
    next();
  });

  app.get("/health", (req, res) => res.json({ ok: true, gigs: store.all().length }));
  app.use("/api/v1", apiRouter({ store, keys, publicUrl, now }));

  const send = (res, lang) =>
    res.set("Cache-Control", "no-cache").type("html").send(renderPage({ gigs: store.all(), lang, publicUrl, now: now() }));

  app.get("/", (req, res) => send(res.vary("Accept-Language"), req.acceptsLanguages(...LANGS) || "en"));
  app.get(LANGS.map((lang) => `/${lang}`), (req, res) => send(res, req.path.slice(1, 3).toLowerCase()));

  app.use(express.static(publicDir, { index: false, maxAge: "1h" }));
  app.use((req, res) => res.redirect(302, "/"));
  return app;
}
