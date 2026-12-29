// The four introduction pages of the web (plan plans/active/2026-12-29-trang-gioi-thieu-web.md, boards TB-1…TB-3, Owner approved
// 29/12/2026). Pure functions: scripts/build-public-pages.mjs reads and writes, this file renders, hashes and checks.
// A page goes public only when content/public-pages/approvals.json holds the hash of exactly the words and links it shows.
import { createHash } from "node:crypto";
import { ARROW, MARK, ORIGIN, STYLE, esc, ld, viDate } from "../../api/_lib/readingWebPage.js";
import { PROGRAMME_DAY_DEFS, buildProgrammeDay } from "../../src/chut/programme.ts";
import { approxMinutes } from "../../src/chut/sequences.ts";

export const SLUGS = ["gioi-thieu", "7-ngay-lam-quen", "an-toan-khi-tap", "tro-giup"];
export const PROGRAMME_SLUG = "7-ngay-lam-quen";
export const MIN_WORDS = 250;
const SITE = "Một chút yoga";

/** Every word the renderer adds around a page's own text. */
export const CHROME = {
  site: SITE, home: "Trang chủ", open: "Mở ứng dụng",
  footer: [["/privacy.html", "Quyền riêng tư"], ["/terms.html", "Điều khoản"], ["/delete-account.html", "Xóa tài khoản"]],
  tagline: `${SITE} · Vạn chút an yên · Magicpen Digital`,
  about: "khoảng", minutes: "phút", noMinutes: "2 bài",
};

/** `{email}` in a page is the address the account deletion page already publishes, so it is written in one place only. */
export function supportEmail(deleteAccountHtml) {
  const found = String(deleteAccountHtml).match(/mailto:([^"'?\s>]+@[^"'?\s>]+)/);
  if (!found) throw new Error("support_email_missing");
  return found[1];
}

const walk = (value, change) => typeof value === "string" ? change(value)
  : Array.isArray(value) ? value.map(item => walk(item, change))
    : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, walk(item, change)]))
      : value;

export const fill = (page, email) => walk(page, text => text.replaceAll("{email}", email));

const realDay = date => /^\d{4}-\d{2}-\d{2}$/.test(date ?? "") && !Number.isNaN(Date.parse(`${date}T00:00:00Z`)) && new Date(`${date}T00:00:00Z`).toISOString().startsWith(date);

export const approvalOf = (approvals, slug, hash) => {
  const entry = approvals?.[slug];
  return entry && entry.sha256 === hash && realDay(entry.date) ? entry : null;
};

// ---- the minutes of the seven days ----

// Same ids as the app (src/courses/contentSnapshot.ts, catalogFromManifest): group-gentle → gentle, video-gentle-01 → 01.
export function coursesFromManifest(manifest) {
  const byId = new Map((manifest?.lessons ?? []).map(lesson => [lesson.id, lesson]));
  return (manifest?.groups ?? []).map(group => {
    const courseId = group.id.startsWith("group-") ? group.id.slice(6) : group.id;
    const prefix = `video-${courseId}-`;
    return {
      id: courseId, title: group.title,
      lessons: group.lesson_ids.map(id => byId.get(id)).filter(Boolean).map(lesson => ({
        id: lesson.id.startsWith(prefix) && lesson.id.length > prefix.length ? lesson.id.slice(prefix.length) : lesson.id,
        title: lesson.title, duration: lesson.duration, youtubeId: lesson.youtube_id, orientation: lesson.orientation,
        visibility: lesson.visibility === "private" || lesson.visibility === "public" ? lesson.visibility : "unlisted",
      })),
    };
  });
}

/** What the app shows today for each day ("2", "1,5"), or null where the day does not play its own two clips. */
export function appMinutes(manifest) {
  if (!manifest) return PROGRAMME_DAY_DEFS.map(() => null);
  const courses = coursesFromManifest(manifest);
  return PROGRAMME_DAY_DEFS.map(def => {
    const own = buildProgrammeDay(courses, def.day);
    const isOwn = own && !own.fallback && !own.repeated && def.clips.every(ref => own.clips.some(clip => clip.lessonId === ref.lessonId || clip.lessonId === `video-${ref.courseId}-${ref.lessonId}`));
    return isOwn && own.totalSeconds > 0 ? approxMinutes(own.totalSeconds) : null;
  });
}

/** The days of the page whose written minutes are not what the app shows. */
export function minuteMismatches(page, minutes) {
  const days = page.blocks.find(block => block.days)?.days.rows ?? [];
  return days.filter(([day, , written]) => minutes[day - 1] !== written).map(([day]) => day);
}

// ---- rendering ----

const list = (tag, items) => `<${tag}>${items.map(item => `<li>${esc(item)}</li>`).join("")}</${tag}>`;

function block(item, { approved, published, wrong }) {
  const same = wrong.length === 0;
  if (item.p !== undefined) return `<p>${esc(!same && item.ifMinutesDiffer ? item.ifMinutesDiffer : item.p)}</p>`;
  if (item.h2 !== undefined) return `<h2>${esc(item.h2)}</h2>`;
  if (item.soft !== undefined) return `<p class="soft">${esc(item.soft)}</p>`;
  if (item.ul) return list("ul", item.ul);
  if (item.ol) return list("ol", item.ol);
  if (item.stop) return `<div class="stop"><b>${esc(item.stop[0])}</b>${esc(item.stop[1])}</div>`;
  if (item.qa) return `<div class="qa"><h2>${esc(item.qa[0])}</h2><p>${esc(item.qa[1])}</p></div>`;
  if (item.facts) {
    return `<dl class="facts">${item.facts.map(([label, value, fallback]) => {
      const shown = value === "{approved}" ? approved : !same && fallback ? fallback : value;
      return shown ? `<div><dt>${esc(label)}</dt><dd>${esc(shown)}</dd></div>` : "";
    }).join("")}</dl>`;
  }
  if (item.days) {
    return `<table><thead><tr>${item.days.head.map(cell => `<th scope="col">${esc(cell)}</th>`).join("")}</tr></thead><tbody>${item.days.rows.map(([day, name, written]) =>
      `<tr><td>${Number(day)}</td><td>${esc(name)}</td><td>${esc(wrong.includes(day) ? CHROME.noMinutes : `${CHROME.about} ${written} ${CHROME.minutes}`)}</td></tr>`).join("")}</tbody></table>`;
  }
  if (item.button !== undefined) return `<a class="btn" href="/">${esc(item.button)}${ARROW}</a>`;
  if (item.links) {
    // A page that is not public yet is not linked to, so no page ever carries a dead link.
    const shown = item.links.filter(([href]) => published.has(href));
    return shown.length ? `<nav class="more" aria-label="Xem thêm">${shown.map(([href, label]) => `<a href="${esc(href)}">${esc(label)}</a>`).join("")}</nav>` : "";
  }
  throw new Error(`unknown_block ${Object.keys(item).join(",")}`);
}

const EXTRA_STYLE = `.facts{margin:0 0 14px;padding:4px 16px;border:1px solid #e2e4db;border-radius:16px;background:#e8eee4;font-size:14px}
.facts div{display:flex;justify-content:space-between;padding:8px 0;border-top:1px solid #d5dbd0}.facts div:first-child{border-top:0}
.facts dt{flex:none;margin-right:12px;color:#4a5a4f}.facts dd{margin:0;font-weight:500;text-align:right}
table{width:100%;margin:0 0 14px;border-collapse:collapse;font-size:15px}th{padding:4px 8px 6px 0;border-bottom:2px solid #bdc8bb;color:#56665a;font-size:12px;font-weight:500;text-align:left}
td{padding:9px 8px 9px 0;border-bottom:1px solid #e2e4db;vertical-align:top}
ol{margin:0 0 12px;padding-left:20px}
.qa{margin-top:12px;padding-top:12px;border-top:1px solid #e2e4db}.qa h2{margin-top:0;font-size:17px}
.more{margin-top:14px}.more a{display:block;padding:11px 0;min-height:44px}
.draft{margin:12px 0 0;padding:10px 14px;border:2px dashed #9a563e;border-radius:12px;color:#6f3626;font-size:13px;overflow-wrap:anywhere}
header nav a.app{display:flex}`;

function structured(page) {
  const url = `${ORIGIN}${page.path}`;
  return ld({ "@context": "https://schema.org", "@graph": [
    { "@type": "Organization", "@id": `${ORIGIN}/#org`, name: "Magicpen Digital", url: `${ORIGIN}/` },
    { "@type": "WebSite", "@id": `${ORIGIN}/#site`, name: SITE, url: `${ORIGIN}/`, inLanguage: "vi", publisher: { "@id": `${ORIGIN}/#org` } },
    { "@type": "WebApplication", "@id": `${ORIGIN}/#app`, name: SITE, url: `${ORIGIN}/`, applicationCategory: "HealthApplication", operatingSystem: "Web", offers: { "@type": "Offer", price: "0", priceCurrency: "VND" } },
    { "@type": "WebPage", "@id": url, url, name: page.title, description: page.description, inLanguage: "vi", isPartOf: { "@id": `${ORIGIN}/#site` } },
    { "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: CHROME.home, item: `${ORIGIN}/` },
      { "@type": "ListItem", position: 2, name: page.crumb, item: url },
    ] },
  ] });
}

/** The words of the page itself: heading and blocks, without the header, footer or draft banner. */
export function renderBody(page, { approved = "", published = new Set(), wrong = [] } = {}) {
  return `<p class="kicker">${esc(page.kicker)}</p><h1>${esc(page.h1)}</h1>${page.blocks.map(item => block(item, { approved, published, wrong })).join("")}`;
}

/** `date` is the day the Owner approved; `draft` is the hash of a page that is not approved (preview builds only). */
export function renderPage(page, { date = "", draft = "", published = new Set(), wrong = [] } = {}) {
  const head = [
    '<meta charset="utf-8">', '<meta name="viewport" content="width=device-width, initial-scale=1">', `<title>${esc(page.title)}</title>`,
    draft ? '<meta name="robots" content="noindex">' : "",
    `<meta name="description" content="${esc(page.description)}">`, `<link rel="canonical" href="${ORIGIN}${esc(page.path)}">`,
    `<meta property="og:type" content="website"><meta property="og:site_name" content="${SITE}"><meta property="og:locale" content="vi_VN">`,
    `<meta property="og:title" content="${esc(page.title)}"><meta property="og:description" content="${esc(page.description)}">`,
    `<meta property="og:url" content="${ORIGIN}${esc(page.path)}"><meta property="og:image" content="${ORIGIN}/share/og-home.png">`,
    '<meta name="theme-color" content="#fffcf7"><link rel="icon" href="/favicon.ico" sizes="32x32"><link rel="icon" type="image/svg+xml" href="/favicon.svg">',
    `<style>${STYLE}\n${EXTRA_STYLE}</style>`, structured(page),
  ].join("");
  return `<!doctype html>
<html lang="vi">
<head>${head}</head>
<body>
<header><a class="brand" href="/">${MARK(24)}${SITE}</a><nav aria-label="Chính"><a class="app" href="/">${CHROME.open}</a></nav></header>
<main class="wrap">
${draft ? `<p class="draft"><b>BẢN NHÁP</b> — chưa được duyệt đăng. Mã duyệt: <code>${draft}</code></p>` : ""}<p class="crumb"><a href="/">${CHROME.home}</a> › ${esc(page.crumb)}</p>
${renderBody(page, { approved: date ? viDate(`${date}T00:00:00+07:00`) : draft ? "chờ duyệt" : "", published, wrong })}
</main>
<footer>${CHROME.footer.map(([href, label]) => `<a href="${href}">${label}</a>`).join("")}<div>${CHROME.tagline}</div></footer>
</body>
</html>
`;
}

// ---- the approval code ----

const ALL_PAGES = new Set(SLUGS.map(slug => `/${slug}`));

/** Everything a visitor, a search engine or an assistant reads on the page — words, links, header, footer and structured data —
 * with every page linked, both with and without the minutes. The styles and the approval date are left out. */
export function pageHash(filled) {
  const days = filled.blocks.find(item => item.days)?.days.rows.map(row => row[0]) ?? [];
  const shown = [[], days].map(wrong => renderPage(filled, { date: "2000-01-01", published: ALL_PAGES, wrong }).replace(/<style>[\s\S]*?<\/style>/, ""));
  return createHash("sha256").update(shown.join("\n")).digest("hex");
}

// ---- the checks a page must pass before it is built ----

const BLOCKED = [
  [/giảm đau|chữa|trị liệu|chuyên gia/i, "blocked_word"],
  [/youtube\.com|youtu\.be|ytimg|youtube-nocookie/i, "youtube_link"],
];

export const textOf = html => html.replace(/<(style|script)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").trim();
export const wordCount = html => textOf(html).split(" ").filter(word => /[\p{L}\p{N}]/u.test(word)).length;

/** Reasons a page may not be built; empty when it may. `names` are teacher names, which no page carries in this version. */
export function problems(page, { email, slug, names = [], videoIds = [] }) {
  const out = [];
  const strings = [];
  walk(page, text => { strings.push(text); return text; });
  const all = strings.join("\n");
  for (const [pattern, reason] of BLOCKED) if (pattern.test(all)) out.push(reason);
  if ((all.match(/[\w.+-]+@[\w-]+\.[\w.-]+/g) ?? []).some(found => found.replace(/\.$/, "") !== email)) out.push("unknown_email");
  // One-word names are ordinary Vietnamese words ("An", "Yên"), and the site's own name is not a teacher.
  const full = names.map(name => String(name ?? "").trim()).filter(name => /\s/.test(name) && !SITE.toLocaleLowerCase("vi").includes(name.toLocaleLowerCase("vi")));
  if (full.some(name => new RegExp(`(?<![\\p{L}])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}])`, "iu").test(all))) out.push("teacher_name");
  if (videoIds.some(id => id && all.includes(id))) out.push("youtube_id");
  if (!page.title || !page.h1 || !page.description || !page.path?.startsWith("/")) out.push("missing_heading");
  if (slug && page.path !== `/${slug}`) out.push("wrong_path");
  // Both the normal page and the one without minutes must be long enough.
  const every = page.blocks.find(item => item.days)?.days.rows.map(row => row[0]) ?? [];
  if (Math.min(wordCount(renderBody(page)), wordCount(renderBody(page, { wrong: every }))) < MIN_WORDS) out.push("too_short");
  const days = page.blocks.find(item => item.days)?.days.rows;
  if (days && JSON.stringify(days.map(([day, name]) => [day, name])) !== JSON.stringify(PROGRAMME_DAY_DEFS.map(def => [def.day, def.title]))) out.push("days_differ_from_app");
  return out;
}
