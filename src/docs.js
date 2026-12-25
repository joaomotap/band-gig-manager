import { STATUSES } from "./validate.js";

export const apiDocs = (base) => `ALBATROZ GIGS API

Adds and edits the gigs shown on ${base}
Send and receive JSON. Base address: ${base}/api/v1

KEY
Reading needs no key. Every change needs this header:
  Authorization: Bearer <your key>
Never put the key in a link, in a gig, or in a message.

BEFORE YOU ADD OR CHANGE A GIG
1. List what is there: GET /gigs?when=all&include=drafts (with your key).
2. If the gig exists, change it with PATCH. Do not add it again.
3. Changes go live at once. If the date, venue or city is not confirmed,
   send "visibility": "draft". Publish it later with PATCH {"visibility": "published"}.
4. Do not guess. Leave out what you do not know.
5. If a gig is called off, set "status": "cancelled" and keep it. Delete only mistakes.

ENDPOINTS
GET    /gigs?when=upcoming|past|all    List gigs (default: upcoming)
         &include=drafts,deleted       Also hidden gigs (needs the key)
GET    /gigs/:id                       One gig
POST   /gigs                           Add a gig
PATCH  /gigs/:id                       Change only the fields you send; null clears an optional field
DELETE /gigs/:id                       Remove a gig (it can be restored)
POST   /gigs/:id/restore               Bring back a removed gig
GET    /changes?limit=50               Who changed what, newest first (needs the key)

FIELDS
date        required  YYYY-MM-DD, the evening of the gig
venue       required  Name of the venue or festival
city        required
time        optional  HH:MM, 24-hour, Lisbon time
country     optional  Two-letter code, default PT
title       optional  Name of the event, if it has one
with        optional  Other bands playing
price       optional  As it should read, for example 10 €
ticketUrl   optional  https link
posterUrl   optional  https link to an image
notes       optional  {"pt": "...", "en": "..."}, short text for each language
status      optional  ${STATUSES.join(", ")} (default scheduled)
visibility  optional  published, draft (default published)

Gigs move to the archive by themselves at 06:00 Lisbon time the morning after.

EXAMPLE
curl -X POST ${base}/api/v1/gigs \\
  -H "Authorization: Bearer $GIGS_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"date":"2027-03-14","time":"21:30","venue":"Example Hall","city":"Porto","visibility":"draft"}'

ERRORS
400 body is not JSON    401 key missing or wrong    404 no such gig
409 duplicate (the reply holds the existing gig), or the gig is deleted
422 a field is wrong (the reply names the field and the fix)
`;
