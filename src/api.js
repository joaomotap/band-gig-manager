import express, { Router } from "express";
import { authenticate, requireKey } from "./auth.js";
import { byLatest, bySoonest, whenIs } from "./dates.js";
import { apiDocs } from "./docs.js";
import { DuplicateGig } from "./store.js";
import { validateGig } from "./validate.js";

export function apiRouter({ store, keys, publicUrl, now }) {
  const api = Router();

  const present = (gig) => ({ ...gig, when: whenIs(gig, now()) });
  const fail = (res, status, code, message, extra) => res.status(status).json({ error: { code, message, ...extra } });

  function changed(res, status, gig) {
    const body = { gig: present(gig) };
    if (gig.deletedAt) body.message = "Deleted. It can be brought back with POST /gigs/:id/restore.";
    else if (gig.visibility === "draft") body.message = "Saved as a draft. It is not on the public page.";
    else if (body.gig.when === "past") body.message = "Live in the archive, because this date has passed. If that is not intended, check the year.";
    else body.message = "Live on the public page.";
    res.status(status).json(body);
  }

  // Hidden gigs look exactly like missing ones to anyone without a key.
  function findGig(req, res, next) {
    const gig = store.get(req.params.id);
    const hidden = gig && (gig.deletedAt || gig.visibility === "draft");
    if (!gig || (hidden && !req.agent)) {
      return fail(res, 404, "not_found", "There is no gig with this id. List them with GET /api/v1/gigs?when=all");
    }
    req.gig = gig;
    next();
  }

  function notDeleted(req, res, next) {
    if (!req.gig.deletedAt) return next();
    fail(res, 409, "deleted", "This gig is deleted. Bring it back first with POST /gigs/:id/restore.");
  }

  function valid(options) {
    return (req, res, next) => {
      const { value, fields } = validateGig(req.body ?? null, options);
      if (fields) {
        const summary = fields.map(({ field, message }) => `${field}: ${message}`).join("; ");
        return fail(res, 422, "invalid", summary, { fields });
      }
      req.changes = value;
      next();
    };
  }

  api.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  api.use(authenticate(keys));

  api.get("/docs", (req, res) => res.type("text/plain").send(apiDocs(publicUrl)));

  api.get("/gigs", (req, res) => {
    const when = req.query.when ?? "upcoming";
    if (!["upcoming", "past", "all"].includes(when)) {
      return fail(res, 422, "invalid", "when: must be one of: upcoming, past, all");
    }
    const include = String(req.query.include ?? "").split(",").filter(Boolean);
    if (include.some((item) => item !== "drafts" && item !== "deleted")) {
      return fail(res, 422, "invalid", "include: must be drafts, deleted, or drafts,deleted");
    }
    if (include.length && !req.agent) return requireKey(req, res);

    const gigs = store
      .all()
      .filter((gig) => !gig.deletedAt || include.includes("deleted"))
      .filter((gig) => gig.visibility === "published" || gig.deletedAt || include.includes("drafts"))
      .map(present)
      .filter((gig) => when === "all" || gig.when === when)
      .sort(when === "past" ? byLatest : bySoonest);
    res.json({ count: gigs.length, gigs });
  });

  // The key is checked before the body is read, so strangers cannot make the server parse anything.
  const body = express.json({ limit: "32kb" });

  api.post("/gigs", requireKey, body, valid(), (req, res) => {
    changed(res, 201, store.create(req.changes, req.agent));
  });
  api.get("/gigs/:id", findGig, (req, res) => res.json({ gig: present(req.gig) }));
  api.patch("/gigs/:id", requireKey, findGig, notDeleted, body, valid({ partial: true }), (req, res) => {
    changed(res, 200, store.update(req.gig, req.changes, req.agent));
  });
  api.delete("/gigs/:id", requireKey, findGig, (req, res) => {
    changed(res, 200, req.gig.deletedAt ? req.gig : store.remove(req.gig, req.agent));
  });
  api.post("/gigs/:id/restore", requireKey, findGig, (req, res) => {
    changed(res, 200, req.gig.deletedAt ? store.restore(req.gig, req.agent) : req.gig);
  });

  api.get("/changes", requireKey, (req, res) => {
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 50, 1), 500);
    res.json({ changes: store.changes(limit) });
  });

  api.use((req, res) => fail(res, 404, "not_found", "No such endpoint. See GET /api/v1/docs"));

  api.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof DuplicateGig) {
      return fail(res, 409, "duplicate", `${error.message} Change it with PATCH /gigs/${error.existing.id} instead.`, {
        existing: present(error.existing),
      });
    }
    if (error.type === "entity.parse.failed") return fail(res, 400, "bad_json", "The request body is not valid JSON.");
    if (error.type === "entity.too.large") return fail(res, 413, "too_large", "The request body is over 32 KB.");
    if (error.status >= 400 && error.status < 500) return fail(res, error.status, "bad_request", "The request could not be read.");
    console.error(error);
    fail(res, 500, "server_error", "Something went wrong and the change may not be saved. Check the gig before trying again.");
  });

  return api;
}
