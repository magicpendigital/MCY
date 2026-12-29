// The public reading lesson pages (plan plans/active/2026-12-25-bai-doc-web.md, boards BD-1 and BD-2, Owner approved 25/12/2026):
// plain HTML and CSS, no JavaScript, no cookies, no analytics. Pure functions: api/bai-doc.js fetches, this file only renders.
// Every value that comes from data goes through esc() (or ld() inside JSON-LD).
export const ORIGIN = "https://motchutyoga.magicpendigital.com";
const AI_SOURCE = "http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia";
const SITE = "Một chút yoga";

export const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const ld = data => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;
const list = value => Array.isArray(value) ? value.filter(item => typeof item === "string" && item.trim()) : [];

export function viDate(iso) {
  const at = new Date(iso ?? "");
  if (Number.isNaN(at.getTime())) return "";
  // Vietnam time, without depending on the server's locale data.
  const local = new Date(at.getTime() + 7 * 3600 * 1000);
  const two = n => String(n).padStart(2, "0");
  return `${two(local.getUTCDate())}/${two(local.getUTCMonth() + 1)}/${local.getUTCFullYear()}`;
}

export const MARK = size => `<svg width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round"><path d="M67 19C53 12 36 15 25 26C13 38 12 56 21 70C29 82 44 87 58 82"/><circle cx="74" cy="34" r="3.5" fill="currentColor" stroke="none"/></g></svg>`;
export const ARROW = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

const face = (weight, subset, range) => `@font-face{font-family:"Source Serif 4";font-style:normal;font-weight:${weight};font-display:swap;src:url(/fonts/source-serif-4-${subset}-${weight}-normal.woff2) format("woff2");unicode-range:${range}}`;
const VIETNAMESE = "U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB";
const LATIN = "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+2074,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD";
const FONTS = [400, 600].map(weight => face(weight, "vietnamese", VIETNAMESE) + face(weight, "latin", LATIN)).join("");

export const STYLE = `${FONTS}
:root{color-scheme:light}*{box-sizing:border-box}
body{margin:0;background:#fffcf7;color:#283d31;font:400 16px/1.55 Roboto,-apple-system,"Segoe UI",sans-serif;-webkit-text-size-adjust:100%;overflow-wrap:break-word}
.wrap{max-width:720px;margin:0 auto;padding:0 20px 28px}
.serif,h1,h2,.brand,.card b{font-family:"Source Serif 4",Georgia,"Times New Roman",serif}
a{color:#8e4b35;text-underline-offset:3px}a:focus-visible{outline:3px solid #283d31;outline-offset:3px;border-radius:6px}
header{display:flex;align-items:center;justify-content:space-between;max-width:1060px;margin:0 auto;padding:6px 20px;border-bottom:1px solid #e2e4db}
.brand{display:flex;align-items:center;min-height:44px;color:#283d31;font-size:18px;text-decoration:none}.brand svg{margin-right:8px;flex:none}
header nav{display:flex}header nav a{display:flex;align-items:center;min-height:44px;margin-left:22px;font-size:14px;font-weight:500}header nav a.app{display:none}
@media (max-width:399px){header{padding-left:16px;padding-right:16px}header nav a{margin-left:14px}}
@media (min-width:360px){header nav a.app.top{display:flex}}
.crumb{margin:14px 0 0;color:#56665a;font-size:13px}.crumb a{display:inline-block;padding:12px 2px;color:#56665a}
.kicker{margin:6px 0 0;color:#8e4b35;font-size:12px;font-weight:500;letter-spacing:.12em}
h1{margin:8px 0 10px;font-size:29px;font-weight:400;line-height:1.22}
h2{margin:4px 0 8px;font-size:19px;font-weight:600;line-height:1.3}
p{margin:0 0 12px}
.by,.soft{color:#56665a;font-size:13px}.by b{color:#283d31;font-weight:500}
.badge,.ai{display:inline-block;border:1px solid #6b766d;border-radius:6px;padding:0 6px;font-size:10px;font-weight:700;letter-spacing:.06em;line-height:1.7}
.stop{margin:0 0 12px;padding:12px 16px;border:1px solid #e0c3ad;border-radius:16px;background:#f5e8dd;color:#5d3a2c;font-size:14px;line-height:1.5}
.stop b{display:block;color:#6f3626}.stop p{margin:0}
figure{margin:4px 0 14px}figure img{display:block;width:100%;height:auto;border-radius:16px;background:#ecebe2}
figcaption{margin-top:6px;color:#56665a;font-size:13px}figcaption .ai{margin-right:8px;color:#283d31}
section{margin-top:14px;padding-top:14px;border-top:1px solid #e2e4db}
ul{margin:0 0 12px;padding-left:20px}
.text .body{font-family:"Source Serif 4",Georgia,"Times New Roman",serif;font-size:18px}
h3{margin:0 0 4px;font-size:16px;font-weight:700}
.btn{display:flex;align-items:center;justify-content:center;min-height:52px;margin-top:12px;border-radius:26px;background:#8e4b35;color:#fffcf7;font-size:15px;font-weight:700;text-decoration:none}
.btn svg{margin-left:8px;flex:none}
.btn.ghost{background:#fff;border:1px solid #6b766d;color:#25372d;font-weight:500}
.center{text-align:center;margin-top:10px}
footer{max-width:720px;margin:26px auto 0;padding:6px 20px 24px;border-top:1px solid #e2e4db;color:#56665a;font-size:13px}
footer a{display:inline-block;min-height:44px;padding:12px 0;margin-right:18px}
.card{display:flex;align-items:center;margin-top:12px;padding:14px 16px;border:1px solid #e2e4db;border-radius:18px;background:#fff;color:#283d31;text-decoration:none}
.thumb{position:relative;flex:none;width:96px;height:72px;margin-right:14px;border-radius:12px;background:#ecebe2;overflow:hidden}
.thumb img{display:block;width:100%;height:100%;object-fit:cover}.thumb .ai{position:absolute;left:4px;bottom:4px;background:#fffcf7}
.card b{display:block;font-size:17px;font-weight:600;line-height:1.3}.card span.meta{color:#56665a;font-size:13px}
.gone{text-align:center;padding-top:44px}.open-app{display:inline-block;min-height:44px;padding:12px 4px}
@media (min-width:900px){h1{font-size:40px}.intro{font-size:18px}header nav a.app{display:flex}}`;

function page({ title, description, path, noindex = false, extra = "", body }) {
  const head = [
    '<meta charset="utf-8">', '<meta name="viewport" content="width=device-width, initial-scale=1">', `<title>${esc(title)}</title>`,
    noindex ? '<meta name="robots" content="noindex">' : "",
    description ? `<meta name="description" content="${esc(description)}">` : "",
    path ? `<link rel="canonical" href="${ORIGIN}${esc(path)}">` : "",
    path ? `<meta property="og:type" content="article"><meta property="og:site_name" content="${SITE}"><meta property="og:locale" content="vi_VN"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${ORIGIN}${esc(path)}"><meta property="og:image" content="${ORIGIN}/share/og-home.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">` : "",
    '<meta name="theme-color" content="#fffcf7"><link rel="icon" href="/favicon.ico" sizes="32x32"><link rel="icon" type="image/svg+xml" href="/favicon.svg">',
    `<style>${STYLE}</style>`, extra,
  ].join("");
  return `<!doctype html>
<html lang="vi">
<head>${head}</head>
<body>
${body}
</body>
</html>
`;
}

// A lesson page offers "Mở ứng dụng" at the top on a phone too (board BD-1); the list and the notices only on a wide screen (BD-2).
const header = (lesson = false) => `<header><a class="brand" href="/">${MARK(24)}${SITE}</a><nav aria-label="Chính"><a href="/bai-doc">Bài đọc</a><a class="app${lesson ? " top" : ""}" href="/">Mở ứng dụng</a></nav></header>`;
// The same three labels as in the app.
const IMAGE_LABEL = { complete: "CÓ HÌNH", partial: "MỘT PHẦN CÓ HÌNH", none: "CHỈ CHỮ" };
const footer = () => `<footer><a href="/privacy.html">Quyền riêng tư</a><a href="/terms.html">Điều khoản</a><a href="/delete-account.html">Xóa tài khoản</a><div>${SITE} · Vạn chút an yên · Magicpen Digital</div></footer>`;

const captionText = image => typeof image.caption === "string" && image.caption ? `${esc(image.caption)} ` : "";
const picture = (src, image, lazy) => `<img src="${esc(src)}" alt="${esc(image.alt)}" width="${Number(image.width) || 0}" height="${Number(image.height) || 0}"${lazy ? ' loading="lazy" decoding="async"' : ""}>`;

function figure(image, imageUrl, lazy) {
  return `<figure>${picture(imageUrl(image.sha256), image, lazy)}<figcaption><span class="ai">HÌNH AI</span>${captionText(image)}Chỉ để minh hoạ.</figcaption></figure>`;
}

// A picture the teacher uploaded (board BD-6): labelled only when it was made by AI.
function uploadFigure(image, imageUrl, lazy) {
  const note = image.ai === true ? `<figcaption><span class="ai">AI</span>${captionText(image)}Hình minh họa tạo bằng AI.</figcaption>` : captionText(image) ? `<figcaption>${captionText(image)}</figcaption>` : "";
  return `<figure>${picture(imageUrl(image.sha256, "jpg"), image, lazy)}${note}</figure>`;
}

// Every picture of one step, drawings from the library first.
const stepImages = step => [...(Array.isArray(step.images) ? step.images : []).map(image => ({ image, draw: figure })), ...(Array.isArray(step.uploads) ? step.uploads : []).map(image => ({ image, draw: uploadFigure }))];

/** entry: one unit of the public list; unit: the published unit file; imageUrl(sha256, extension): the public image address. */
export function lessonPage(entry, unit, imageUrl) {
  const path = `/bai-doc/${entry.id}`;
  const title = `${unit.title} · ${SITE}`;
  const count = unit.steps.length;
  const description = `Bài đọc của ${entry.author}: ${count} bước, có dấu hiệu dừng.`;
  const images = unit.steps.flatMap(stepImages);
  const textOnly = images.length === 0;
  const label = textOnly ? IMAGE_LABEL.none : IMAGE_LABEL[entry.images];
  const updated = viDate(entry.updatedAt);
  const prepare = [...list(unit.prerequisites), ...list(unit.preparation)];
  const stops = list(unit.stopGuidance);
  const bullets = items => `<ul>${items.map(item => `<li>${esc(item)}</li>`).join("")}</ul>`;
  const block = (heading, html) => `<section><h2>${heading}</h2>${html}</section>`;
  const steps = unit.steps.map((step, index) => {
    const onlyHere = step.stopCue && !stops.includes(step.stopCue) ? step.stopCue : "";
    return `<section id="buoc-${index + 1}"><p class="kicker">BƯỚC ${index + 1} / ${count}</p><h2>${esc(step.title)}</h2>${stepImages(step).map(({ image, draw }) => draw(image, imageUrl, true)).join("")}<p class="body">${esc(step.body)}</p>${step.detail ? `<p class="soft">${esc(step.detail)}</p>` : ""}${step.alternative ? `<h3>Lựa chọn nhẹ hơn</h3><p>${esc(step.alternative)}</p>` : ""}${onlyHere ? `<div class="stop"><b>Riêng bước này, dừng khi</b><p>${esc(onlyHere)}</p></div>` : ""}</section>`;
  }).join("");
  const data = [{
    "@context": "https://schema.org", "@type": "Article", headline: unit.title, description, inLanguage: "vi",
    mainEntityOfPage: `${ORIGIN}${path}`, author: { "@type": "Person", name: entry.author }, publisher: { "@type": "Organization", name: "Magicpen Digital" },
    ...(updated ? { dateModified: entry.updatedAt } : {}),
    ...(images.length ? { image: images.map(({ image, draw }) => ({ "@type": "ImageObject", contentUrl: imageUrl(image.sha256, draw === uploadFigure ? "jpg" : "webp"), caption: image.alt,
      ...(draw === figure || image.ai === true ? { creditText: "Hình do AI tạo, chỉ để minh hoạ", digitalSourceType: AI_SOURCE } : { creditText: entry.author }) })) } : {}),
  }, {
    "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [["Trang chủ", `${ORIGIN}/`], ["Bài đọc", `${ORIGIN}/bai-doc`], [unit.title, `${ORIGIN}${path}`]]
      .map(([name, item], index) => ({ "@type": "ListItem", position: index + 1, name, item })),
  }];
  const body = `${header(true)}
<main class="wrap${textOnly ? " text" : ""}">
<p class="crumb"><a href="/">Trang chủ</a> › <a href="/bai-doc">Bài đọc</a></p>
<article>
<p class="kicker">BÀI ĐỌC</p>
<h1>${esc(unit.title)}</h1>
<p class="by">Người soạn: <b>${esc(entry.author)}</b>${updated ? ` · cập nhật ${updated}` : ""} · ${count} bước</p>
${label ? `<p><span class="badge">${label}</span></p>` : ""}
${unit.intro ? `<p class="intro">${esc(unit.intro)}</p>` : ""}
<div class="stop"><b>Dừng khi cần</b><p>${esc(stops.join(" "))}</p></div>
<p class="soft">Bài đọc để tham khảo khi tự tập, không phải tư vấn y khoa.</p>
${images.length ? images[0].draw(images[0].image, imageUrl, false) : ""}
${unit.audience ? block("Dành cho ai", `<p>${esc(unit.audience)}</p>`) : ""}
${list(unit.learningObjectives).length ? block("Bạn sẽ nhận ra gì", bullets(list(unit.learningObjectives))) : ""}
${prepare.length ? block("Chuẩn bị", bullets(prepare)) : ""}
${steps}
</article>
<section><a class="btn" href="/">Mở ứng dụng ${SITE}${ARROW}</a><p class="soft center">Tập cùng video trong ứng dụng, không cần tài khoản.</p><a class="btn ghost" href="/bai-doc">Các bài đọc khác</a></section>
</main>
${footer()}`;
  return page({ title, description, path, extra: data.map(ld).join(""), body });
}

export function indexPage(entries, imageUrl) {
  const thumb = (src, label) => `<span class="thumb"><img src="${esc(src)}" alt="" width="96" height="72" loading="lazy" decoding="async">${label ? `<span class="ai">${label}</span>` : ""}</span>`;
  const cover = entry => entry.image ? thumb(imageUrl(entry.image), "HÌNH AI") : entry.upload ? thumb(imageUrl(entry.upload.sha256, "jpg"), entry.upload.ai ? "AI" : "") : "";
  const cards = entries.map(entry => `<a class="card" href="/bai-doc/${esc(entry.id)}">${cover(entry)}<span><b>${esc(entry.title)}</b><span class="meta">${esc(entry.author)} · ${Number(entry.steps) || 0} bước</span></span></a>`).join("\n");
  const description = "Đọc chậm trước khi tập. Mỗi bài có người soạn đứng tên.";
  return page({ title: `Bài đọc · ${SITE}`, description, path: "/bai-doc", body: `${header()}
<main class="wrap">
<p class="crumb"><a href="/">Trang chủ</a> › Bài đọc</p>
<h1>Bài đọc</h1>
<p>${description}</p>
${cards}
</main>
${footer()}` });
}

export const gonePage = () => page({ title: `Bài đọc · ${SITE}`, noindex: true, body: `${header()}
<main class="wrap gone">
<h1>Bài này tạm thời không còn hiển thị.</h1>
<p class="soft">Bạn có thể chọn một bài đọc khác.</p>
<a class="btn" href="/bai-doc">Các bài đọc${ARROW}</a>
<p class="center"><a class="open-app" href="/">Mở ${SITE}</a></p>
</main>
${footer()}` });

/** No lesson anywhere: nothing links here, so this is only reached by a typed or an old address. */
export const emptyPage = () => page({ title: `Bài đọc · ${SITE}`, noindex: true, body: `${header()}
<main class="wrap gone">
<h1>Bài này tạm thời không còn hiển thị.</h1>
<a class="btn" href="/">Mở ${SITE}${ARROW}</a>
</main>
${footer()}` });

export const unavailablePage = () => page({ title: `Bài đọc · ${SITE}`, noindex: true, body: `${header()}
<main class="wrap gone">
<h1>Chưa tải được bài đọc.</h1>
<p class="soft">Hãy thử lại sau ít phút.</p>
<a class="btn" href="/">Mở ${SITE}${ARROW}</a>
</main>
${footer()}` });

export function sitemap(entries) {
  const paths = ["/", ...(entries.length ? ["/bai-doc", ...entries.map(entry => `/bai-doc/${entry.id}`)] : [])];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map(path => `  <url><loc>${ORIGIN}${esc(path)}</loc></url>`).join("\n")}
</urlset>
`;
}
