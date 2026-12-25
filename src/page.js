import { byLatest, bySoonest, whenIs } from "./dates.js";
import { LANGS, STRINGS } from "./i18n.js";

const HOME = "https://albatroz.band";
const BOOKING = "booking@albatroz.band";

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (value) => String(value).replace(/[&<>"']/g, (char) => ESCAPES[char]);

const longDate = (gig, t) =>
  new Intl.DateTimeFormat(t.locale, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${gig.date}T00:00:00Z`));

const weekday = (gig, t) =>
  new Intl.DateTimeFormat(t.locale, { weekday: "long", timeZone: "UTC" }).format(new Date(`${gig.date}T00:00:00Z`));

function place(gig, t) {
  if (gig.country === "PT") return gig.city;
  return `${gig.city}, ${new Intl.DisplayNames(t.locale, { type: "region" }).of(gig.country)}`;
}

// The date disc from the tour poster: day over month, cut by a slash.
function disc(gig, t) {
  const [, month, day] = gig.date.split("-");
  return `<time class="disc" datetime="${gig.date}"><span class="sr">${esc(longDate(gig, t))}</span><span class="day" aria-hidden="true">${day}</span><span class="month" aria-hidden="true">${month}</span></time>`;
}

function status(gig, t) {
  return gig.status === "scheduled" ? "" : `<strong class="status">${esc(t.status[gig.status])}</strong>`;
}

const isOff = (gig) => gig.status === "cancelled" || gig.status === "postponed";

function details(gig, t) {
  const facts = [weekday(gig, t), gig.time, gig.price].filter(Boolean).map((fact) => `<span>${esc(fact)}</span>`);
  return [
    gig.title && `<p class="event">${esc(gig.title)}</p>`,
    `<p class="facts">${facts.join("")}</p>`,
    gig.with && `<p>${esc(t.with)} ${esc(gig.with)}</p>`,
  ].filter(Boolean).join("");
}

function note(gig, lang) {
  // A note written in one language still beats no note.
  const other = LANGS.find((code) => code !== lang);
  if (gig.notes?.[lang]) return `<p class="note">${esc(gig.notes[lang])}</p>`;
  if (gig.notes?.[other]) return `<p class="note" lang="${other}">${esc(gig.notes[other])}</p>`;
  return "";
}

function ticketLink(gig, t) {
  if (!gig.ticketUrl || isOff(gig) || gig.status === "sold_out") return "";
  return `<a class="button" href="${esc(gig.ticketUrl)}" rel="noopener">${esc(t.tickets)}<span class="sr">: ${esc(gig.venue)}</span></a>`;
}

function venueLine(gig, t, tag) {
  return `<${tag} class="venue"><span class="name">${esc(gig.venue)}</span> <span class="city">${esc(place(gig, t))}</span></${tag}>`;
}

function featured(gig, t, lang) {
  const poster = gig.posterUrl
    ? `<a class="poster" href="${esc(gig.posterUrl)}" rel="noopener"><img src="${esc(gig.posterUrl)}" alt="${esc(`${t.posterAlt}: ${gig.venue}`)}" referrerpolicy="no-referrer"></a>`
    : "";
  return `<article class="featured${isOff(gig) ? " off" : ""}${poster ? " has-poster" : ""}">
      <div class="featured-text">
        <h2 class="label">${esc(t.next)}</h2>
        <div class="bill">${disc(gig, t)}${venueLine(gig, t, "h3")}</div>
        <div class="info">${status(gig, t)}${details(gig, t)}${note(gig, lang)}${ticketLink(gig, t)}</div>
      </div>${poster}
    </article>`;
}

function row(gig, t, lang) {
  const poster = gig.posterUrl ? `<a class="text-link" href="${esc(gig.posterUrl)}" rel="noopener">${esc(t.poster)}</a>` : "";
  return `<li class="row${isOff(gig) ? " off" : ""}">
        ${disc(gig, t)}
        <div class="row-text">${venueLine(gig, t, "h3")}<div class="info">${details(gig, t)}${note(gig, lang)}</div></div>
        <div class="row-end">${status(gig, t)}${ticketLink(gig, t)}${poster}</div>
      </li>`;
}

function archive(gigs, t) {
  if (!gigs.length) return "";
  const years = new Map();
  for (const gig of gigs) {
    const year = gig.date.slice(0, 4);
    years.set(year, [...(years.get(year) ?? []), gig]);
  }
  const sections = [...years].map(([year, list]) => `<section class="year">
        <h3>${year}</h3>
        <ul>${list.map((gig) => {
          const [, month, day] = gig.date.split("-");
          const label = gig.title ? `${gig.venue}, ${gig.title}` : gig.venue;
          return `<li><time datetime="${gig.date}">${day}/${month}</time><span class="past-venue">${esc(label)}</span><span class="past-city">${esc(place(gig, t))}</span>${status(gig, t)}</li>`;
        }).join("")}</ul>
      </section>`);
  return `<details class="archive">
      <summary><h2>${esc(t.archive)}</h2><span class="count">${gigs.length}</span></summary>
      ${sections.join("")}
    </details>`;
}

const EVENT_STATUS = { postponed: "EventPostponed", cancelled: "EventCancelled" };

function structuredData(gigs) {
  const events = gigs.map((gig) => ({
    "@context": "https://schema.org",
    "@type": "MusicEvent",
    name: gig.title ?? `Albatroz, ${gig.venue}`,
    startDate: gig.time ? `${gig.date}T${gig.time}` : gig.date,
    eventStatus: `https://schema.org/${EVENT_STATUS[gig.status] ?? "EventScheduled"}`,
    location: {
      "@type": "Place",
      name: gig.venue,
      address: { "@type": "PostalAddress", addressLocality: gig.city, addressCountry: gig.country },
    },
    performer: { "@type": "MusicGroup", name: "Albatroz", url: HOME },
    ...(gig.posterUrl && { image: gig.posterUrl }),
    ...(gig.ticketUrl && {
      offers: {
        "@type": "Offer",
        url: gig.ticketUrl,
        availability: `https://schema.org/${gig.status === "sold_out" ? "SoldOut" : "InStock"}`,
      },
    }),
  }));
  if (!events.length) return "";
  // "<" is escaped so that gig text can never close the script element.
  return `<script type="application/ld+json">${JSON.stringify(events).replace(/</g, "\\u003c")}</script>`;
}

export function renderPage({ gigs, lang, publicUrl, now }) {
  const t = STRINGS[lang];
  const visible = gigs.filter((gig) => gig.visibility === "published" && !gig.deletedAt);
  const upcoming = visible.filter((gig) => whenIs(gig, now) === "upcoming").sort(bySoonest);
  const past = visible.filter((gig) => whenIs(gig, now) === "past").sort(byLatest);

  // Feature the first gig that is going ahead; one that is off stays in the list.
  const lead = upcoming.find((gig) => !isOff(gig)) ?? upcoming[0];
  const rest = upcoming.filter((gig) => gig !== lead);

  const main = lead
    ? `${featured(lead, t, lang)}
    ${rest.length ? `<section class="more"><h2 class="label">${esc(t.more)}</h2><ul class="rows">${rest.map((gig) => row(gig, t, lang)).join("")}</ul></section>` : ""}`
    : `<section class="empty">
      <h2>${esc(t.emptyTitle)}</h2>
      <p>${esc(t.emptyBody)}</p>
      <a class="button" href="mailto:${BOOKING}">${esc(t.booking)}</a>
    </section>`;

  const switcher = LANGS.map((code) =>
    code === lang
      ? `<span aria-current="true">${code.toUpperCase()}</span>`
      : `<a href="/${code}" hreflang="${code}" lang="${code}">${code.toUpperCase()}</a>`,
  ).join("");

  return `<!doctype html>
<html lang="${lang === "pt" ? "pt-PT" : "en"}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(t.title)}</title>
  <meta name="description" content="${esc(t.description)}">
  <meta name="theme-color" content="#000000">
  <link rel="canonical" href="${publicUrl}/${lang}">
  ${LANGS.map((code) => `<link rel="alternate" hreflang="${code}" href="${publicUrl}/${code}">`).join("\n  ")}
  <link rel="alternate" hreflang="x-default" href="${publicUrl}/">
  <meta property="og:type" content="website">
  <meta property="og:title" content="${esc(t.title)}">
  <meta property="og:description" content="${esc(t.description)}">
  <meta property="og:url" content="${publicUrl}/${lang}">
  <meta property="og:image" content="${publicUrl}/share.jpg">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="/icon.svg" type="image/svg+xml">
  <link rel="preload" href="/fonts/stencil-800.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/style.css">
  ${structuredData(upcoming)}
</head>
<body>
  <div class="birds" aria-hidden="true"></div>
  <header>
    <a class="wordmark" href="${HOME}" aria-label="${esc(t.home)}">Albatroz</a>
    <nav class="langs" aria-label="${esc(t.language)}">${switcher}</nav>
  </header>
  <main>
    <h1 class="sr">${esc(t.upcoming)}</h1>
    ${main}
    ${archive(past, t)}
  </main>
  <footer><a href="mailto:${BOOKING}">${BOOKING}</a></footer>
</body>
</html>
`;
}
