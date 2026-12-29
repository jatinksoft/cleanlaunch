/**
 * Share pictures (WhatsApp, LinkedIn, X…), 1200×630, same night sky as the campaign emails:
 *   public/share/launchevo.jpg  the picture for the site
 *   public/share/product.jpg    the backdrop product pages write their name on
 * WhatsApp may crop to the middle square, so the logo and headline stay inside it.
 *   node scripts/share-art.mjs   (needs the Segoe UI font; then raise SHARE_VERSION in src/lib/seo.ts)
 */
import { mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const W = 1200, H = 630;
const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const OUT = at("../public/share/");
mkdirSync(OUT, { recursive: true });

// The logo's own L (tower, rocket, flame), read from the one place it is drawn.
const art = readFileSync(at("../src/components/brand-art.ts"), "utf8");
const body = art.match(/const ROCKET_BODY = "([^"]+)"/)[1];
const L = art.match(/export function lArtFlat[\s\S]*?return `([\s\S]*?)`;/)[1].replaceAll("${ink}", "#fff").replaceAll("${ROCKET_BODY}", body);

let seed = 11; // fixed, so the art never changes between runs
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const stars = (n) => Array.from({ length: n }, () => `<circle cx="${(rnd() * W).toFixed(1)}" cy="${(rnd() * H).toFixed(1)}" r="${(rnd() < 0.15 ? 2.6 : 1 + rnd()).toFixed(1)}" fill="#fff" opacity="${(0.25 + rnd() * 0.55).toFixed(2)}"/>`).join("");
const sparkle = (x, y, s, c = "#ffd166") => `<path transform="translate(${x} ${y}) scale(${s})" d="M0-1C.18-.18.18-.18 1 0 .18.18.18.18 0 1-.18.18-.18.18-1 0-.18-.18-.18-.18 0-1z" fill="${c}"/>`;
const planet = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#planet)"/><circle cx="${x - r * 0.35}" cy="${y - r * 0.3}" r="${r * 0.18}" fill="#fff" opacity=".18"/><ellipse cx="${x}" cy="${y}" rx="${r * 1.7}" ry="${r * 0.38}" fill="none" stroke="#ffd1ee" stroke-opacity=".7" stroke-width="5" transform="rotate(-18 ${x} ${y})"/>`;
const rocket = (x, y, turn, s) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s}) translate(-26 -90)">
  <ellipse cx="26" cy="250" rx="60" ry="90" fill="url(#flameGlow)"/>
  <path d="M6 172C10 214 18 246 26.4 296C35 246 43 214 47 172z" fill="url(#flame)"/><path d="M15 172C18 200 22 222 26.4 250C31 222 35 200 38 172z" fill="#fff3c4"/>
  <g transform="scale(4.4 3.4)"><path d="${body}" fill="url(#body)"/><path d="M1 16.5C1 10 2.4 4.2 6 0V51H-2.2v-4.4L1 40z" fill="#a993ff"/><path d="M1 30.5h10v2.6H1z" fill="#fff" fill-opacity=".55"/></g>
  <circle cx="26.4" cy="66" r="12" fill="#0d0a26" stroke="#fff" stroke-width="4.5"/><circle cx="22.5" cy="62" r="3.6" fill="#8fe3ff"/></g>`;
const FONT = `font-family="Segoe UI"`;
/** The wordmark on its own grid: 100px type, baseline 96, about 470 wide. */
const wordmark = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><g transform="translate(-4 0)">${L}</g><text x="59" y="96" ${FONT} font-weight="900" font-size="100" letter-spacing="-3.5" fill="#fff">aunch<tspan fill="#e7d3b5">evo</tspan></text></g>`;

const sky = (inside) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a1572"/><stop offset=".55" stop-color="#0f0b2e"/><stop offset="1" stop-color="#3d0f63"/></linearGradient>
  <radialGradient id="glowA"><stop offset="0" stop-color="#8b6cff" stop-opacity=".7"/><stop offset="1" stop-color="#8b6cff" stop-opacity="0"/></radialGradient>
  <radialGradient id="glowB"><stop offset="0" stop-color="#ff5fa8" stop-opacity=".45"/><stop offset="1" stop-color="#ff5fa8" stop-opacity="0"/></radialGradient>
  <radialGradient id="flameGlow"><stop offset="0" stop-color="#ff9a3d" stop-opacity=".55"/><stop offset="1" stop-color="#ff9a3d" stop-opacity="0"/></radialGradient>
  <linearGradient id="flame" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd166"/><stop offset=".5" stop-color="#ff7a3d"/><stop offset="1" stop-color="#ff3d6e" stop-opacity="0"/></linearGradient>
  <linearGradient id="body"><stop offset="0" stop-color="#8b6cff"/><stop offset=".6" stop-color="#6c4cf0"/><stop offset="1" stop-color="#4a2bc9"/></linearGradient>
  <linearGradient id="planet" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9ad5"/><stop offset="1" stop-color="#7b3fe4"/></linearGradient>
</defs><rect width="${W}" height="${H}" fill="url(#bg)"/>
<circle cx="1000" cy="110" r="380" fill="url(#glowA)"/><circle cx="120" cy="590" r="360" fill="url(#glowB)"/>
<g fill="none" stroke="#fff" stroke-opacity=".1" stroke-width="2"><ellipse cx="600" cy="330" rx="570" ry="230"/><ellipse cx="600" cy="330" rx="430" ry="165" stroke-dasharray="4 10"/></g>
${stars(110)}${inside}</svg>`;

const middle = (y, size, weight, fill, text) => `<text x="600" y="${y}" text-anchor="middle" ${FONT} font-weight="${weight}" font-size="${size}" fill="${fill}">${text}</text>`;

const pictures = {
  launchevo: sky(`
    ${planet(140, 150, 58)}
    ${rocket(1070, 250, 16, 1.15)}
    ${sparkle(250, 470, 16)}${sparkle(940, 90, 20)}${sparkle(90, 400, 11, "#fff")}${sparkle(980, 540, 12, "#fff")}
    ${wordmark(322, 82, 1.13)}
    ${middle(300, 58, 900, "#fff", "Launch your startup.")}
    ${middle(362, 49, 900, "#c9bcff", "Get found. Keep growing.")}
    ${middle(434, 27, 600, "#e6e1ff", "Weekly launches · SEO and AI reports · Directories")}
    <rect x="455" y="486" width="290" height="66" rx="33" fill="#fff"/>${middle(529, 30, 800, "#4a2bc9", "launchevo.com")}
  `),
  product: sky(`
    ${rocket(1090, 420, 16, 0.95)}
    ${sparkle(1010, 330, 14)}${sparkle(820, 60, 11, "#fff")}
    ${wordmark(72, 512, 0.62)}
  `),
};
for (const [name, svg] of Object.entries(pictures)) {
  const { size } = await sharp(Buffer.from(svg)).jpeg({ quality: 88, chromaSubsampling: "4:4:4", mozjpeg: true }).toFile(`${OUT}${name}.jpg`);
  console.log(name, Math.round(size / 1024), "KB");
}
