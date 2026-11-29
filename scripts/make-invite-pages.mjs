// X2 (plan 2026-11-29-x2-invite-links): writes public/tap/<slug>.html, the link-preview page for each Chút topic.
// Each page carries Open Graph tags for Zalo/Messenger/Facebook and sends the visitor straight to /?chuoi=<slug>,
// forwarding only the k/m counting parameters when they have the expected shape. Rerun after changing the copy.
import { writeFileSync, mkdirSync } from "node:fs";

const ORIGIN = "https://motchutyoga.magicpendigital.com";
export const INVITE_TOPICS = [
  { slug: "co-vai", label: "Cổ và vai" },
  { slug: "lung", label: "Lưng" },
  { slug: "hong-chan", label: "Hông và chân" },
  { slug: "toan-than", label: "Toàn thân" },
];
const DESCRIPTION = "Vài phút tập nhẹ, mở là tập. Không cần cài app.";

function page({ slug, label }) {
  const title = `Một chút yoga · ${label}`;
  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title}</title>
<meta name="description" content="${DESCRIPTION}" />
<meta name="theme-color" content="#fffcf7" />
<meta name="robots" content="noindex" />
<link rel="icon" type="image/svg+xml" href="/favicon.svg" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="Một chút yoga" />
<meta property="og:locale" content="vi_VN" />
<meta property="og:title" content="${title}" />
<meta property="og:description" content="${DESCRIPTION}" />
<meta property="og:url" content="${ORIGIN}/tap/${slug}" />
<meta property="og:image" content="${ORIGIN}/share/og-${slug}.png" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:image:alt" content="${title}. ${DESCRIPTION}" />
<meta name="twitter:card" content="summary_large_image" />
<meta http-equiv="refresh" content="0; url=/?chuoi=${slug}" />
<script>
(function () {
  var target = "/?chuoi=${slug}";
  try {
    var params = new URLSearchParams(window.location.search);
    var kind = params.get("k");
    var code = params.get("m");
    if ((kind === "s1" || kind === "s4") && /^[a-z0-9]{8}$/.test(code || "")) target += "&k=" + kind + "&m=" + code;
  } catch (error) {}
  window.location.replace(target);
})();
</script>
<style>body{margin:0;background:#fffcf7;color:#27382e;font:16px/1.5 Roboto,"Helvetica Neue",Arial,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;text-align:center;padding:24px}a{color:#8e4b35}</style>
</head>
<body>
<p>Đang mở chuỗi ${label.toLowerCase()}… <a href="/?chuoi=${slug}">Mở ngay</a></p>
</body>
</html>
`;
}

mkdirSync(new URL("../public/tap/", import.meta.url), { recursive: true });
for (const topic of INVITE_TOPICS) writeFileSync(new URL(`../public/tap/${topic.slug}.html`, import.meta.url), page(topic));
console.log(`wrote ${INVITE_TOPICS.length} /tap pages`);
