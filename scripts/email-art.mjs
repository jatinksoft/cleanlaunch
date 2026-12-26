/**
 * Banner illustrations for the campaign emails (public/email/*.jpg, 1120×480, shown at 2x).
 * Pictures, not CSS: Gmail strips gradients and recolours in dark mode, an image stays as drawn.
 *   node scripts/email-art.mjs
 */
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const W = 1120, H = 480;
const OUT = fileURLToPath(new URL("../public/email/", import.meta.url));
mkdirSync(OUT, { recursive: true });

// Deterministic "random" so the art never changes between runs.
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const stars = (n, area = [0, 0, W, H]) =>
  Array.from({ length: n }, () => {
    const x = area[0] + rnd() * (area[2] - area[0]), y = area[1] + rnd() * (area[3] - area[1]);
    const r = rnd() < 0.15 ? 2.4 : 1 + rnd() * 1.1;
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="#fff" opacity="${(0.35 + rnd() * 0.6).toFixed(2)}"/>`;
  }).join("");

const CONFETTI = ["#ffd166", "#ff6b9d", "#4dd4ff", "#a78bfa", "#7cf0b5"];
const confetti = (n, area) =>
  Array.from({ length: n }, () => {
    const x = area[0] + rnd() * (area[2] - area[0]), y = area[1] + rnd() * (area[3] - area[1]);
    const c = CONFETTI[Math.floor(rnd() * CONFETTI.length)], a = Math.floor(rnd() * 180);
    return rnd() < 0.3
      ? `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(4 + rnd() * 3).toFixed(1)}" fill="${c}"/>`
      : `<rect x="${(x - 7).toFixed(0)}" y="${(y - 3).toFixed(0)}" width="14" height="6" rx="2" fill="${c}" transform="rotate(${a} ${x.toFixed(0)} ${y.toFixed(0)})"/>`;
  }).join("");

const sparkle = (x, y, s, c = "#ffd166") =>
  `<path d="M${x} ${y - s}C${x + s * 0.18} ${y - s * 0.18} ${x + s * 0.18} ${y - s * 0.18} ${x + s} ${y}C${x + s * 0.18} ${y + s * 0.18} ${x + s * 0.18} ${y + s * 0.18} ${x} ${y + s}C${x - s * 0.18} ${y + s * 0.18} ${x - s * 0.18} ${y + s * 0.18} ${x - s} ${y}C${x - s * 0.18} ${y - s * 0.18} ${x - s * 0.18} ${y - s * 0.18} ${x} ${y - s}z" fill="${c}"/>`;

// The brand rocket (same outline as the logo), pointing up; ~72 wide, 173 tall plus flame.
const ROCKET = `
<g id="rk">
  <ellipse cx="26" cy="250" rx="60" ry="90" fill="url(#flameGlow)"/>
  <path d="M6 172C10 214 18 246 26.4 296C35 246 43 214 47 172z" fill="url(#flame)"/>
  <path d="M15 172C18 200 22 222 26.4 250C31 222 35 200 38 172z" fill="#fff3c4"/>
  <g transform="scale(4.4 3.4)">
    <path d="M6 0C9.6 4.2 11 10 11 16.5V40l3.2 6.6V51H-2.2v-4.4L1 40V16.5C1 10 2.4 4.2 6 0z" fill="url(#body)"/>
    <path d="M1 16.5C1 10 2.4 4.2 6 0V51H-2.2v-4.4L1 40z" fill="#a993ff"/>
    <path d="M1 30.5h10v2.6H1z" fill="#fff" fill-opacity=".55"/>
  </g>
  <circle cx="26.4" cy="66" r="12" fill="#0d0a26" stroke="#fff" stroke-width="4.5"/>
  <circle cx="22.5" cy="62" r="3.6" fill="#8fe3ff"/>
</g>`;

const defs = (extra = "") => `<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a1572"/><stop offset=".55" stop-color="#0f0b2e"/><stop offset="1" stop-color="#3d0f63"/></linearGradient>
  <radialGradient id="glowA" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#8b6cff" stop-opacity=".75"/><stop offset="1" stop-color="#8b6cff" stop-opacity="0"/></radialGradient>
  <radialGradient id="glowB" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ff5fa8" stop-opacity=".5"/><stop offset="1" stop-color="#ff5fa8" stop-opacity="0"/></radialGradient>
  <radialGradient id="flameGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ff9a3d" stop-opacity=".55"/><stop offset="1" stop-color="#ff9a3d" stop-opacity="0"/></radialGradient>
  <linearGradient id="flame" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd166"/><stop offset=".5" stop-color="#ff7a3d"/><stop offset="1" stop-color="#ff3d6e" stop-opacity="0"/></linearGradient>
  <linearGradient id="body" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8b6cff"/><stop offset=".6" stop-color="#6c4cf0"/><stop offset="1" stop-color="#4a2bc9"/></linearGradient>
  <linearGradient id="planet" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9ad5"/><stop offset="1" stop-color="#7b3fe4"/></linearGradient>
  ${ROCKET}
  ${extra}
</defs>`;

const frame = (body, extraDefs = "") => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
${defs(extraDefs)}
<rect width="${W}" height="${H}" fill="url(#bg)"/>
<circle cx="900" cy="90" r="320" fill="url(#glowA)"/>
<circle cx="140" cy="440" r="300" fill="url(#glowB)"/>
<g fill="none" stroke="#fff" stroke-opacity=".1" stroke-width="2"><ellipse cx="560" cy="250" rx="520" ry="170"/><ellipse cx="560" cy="250" rx="380" ry="120" stroke-dasharray="4 10"/></g>
${stars(90)}
${body}
</svg>`;

const planet = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#planet)"/><circle cx="${x - r * 0.35}" cy="${y - r * 0.3}" r="${r * 0.18}" fill="#fff" opacity=".18"/><ellipse cx="${x}" cy="${y}" rx="${r * 1.7}" ry="${r * 0.38}" fill="none" stroke="#ffd1ee" stroke-opacity=".7" stroke-width="5" transform="rotate(-18 ${x} ${y})"/>`;

const scenes = {
  // Big news: the rocket climbs out of a smoke trail through confetti.
  announcement: frame(`
    <path d="M60 520C260 470 420 400 610 300" stroke="#fff" stroke-opacity=".14" stroke-width="56" stroke-linecap="round" fill="none"/>
    <path d="M60 520C260 470 420 400 610 300" stroke="#fff" stroke-opacity=".12" stroke-width="22" stroke-linecap="round" fill="none"/>
    ${[[180, 470, 34], [300, 425, 28], [420, 375, 24], [520, 335, 20]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity=".13"/>`).join("")}
    ${planet(1010, 400, 70)}
    ${confetti(46, [80, 20, 1060, 300])}
    <circle cx="700" cy="200" r="150" fill="url(#glowA)"/>
    <use xlink:href="#rk" transform="translate(690 40) rotate(48 26 150) scale(1.15)"/>
    ${sparkle(250, 110, 18)}${sparkle(980, 210, 12, "#fff")}${sparkle(420, 60, 10, "#fff")}
  `),

  // Launch invite: the rocket waits on the L-shaped launch tower, smoke at its feet.
  "launch-invite": frame(`
    ${planet(150, 120, 54)}
    <rect x="300" y="420" width="520" height="70" rx="10" fill="#1a1245"/>
    <rect x="300" y="420" width="520" height="6" rx="3" fill="#8b6cff"/>
    <g>
      <rect x="430" y="120" width="40" height="300" fill="#251a5c"/>
      <path d="M430 120l40 40M470 120l-40 40M430 160l40 40M470 160l-40 40M430 200l40 40M470 200l-40 40M430 240l40 40M470 240l-40 40M430 280l40 40M470 280l-40 40M430 320l40 40M470 320l-40 40M430 360l40 40M470 360l-40 40" stroke="#5a46b8" stroke-width="3"/>
      <rect x="470" y="200" width="70" height="10" fill="#3a2b85"/><rect x="470" y="300" width="70" height="10" fill="#3a2b85"/>
      <circle cx="450" cy="112" r="9" fill="#ff6b9d"/><circle cx="450" cy="112" r="20" fill="#ff6b9d" opacity=".25"/>
    </g>
    <circle cx="590" cy="300" r="170" fill="url(#glowA)"/>
    <use xlink:href="#rk" transform="translate(548 172) scale(1.42 1.42)" />
    <g fill="#fff">${[[520, 430, 30], [560, 418, 38], [610, 412, 44], [662, 418, 38], [702, 430, 30], [470, 440, 22], [748, 440, 22]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" opacity=".92"/>`).join("")}</g>
    <g font-family="Segoe UI, Arial, sans-serif" font-weight="800">
      <rect x="820" y="150" width="200" height="120" rx="22" fill="#fff" fill-opacity=".08" stroke="#fff" stroke-opacity=".2" stroke-width="2"/>
      <text x="920" y="200" text-anchor="middle" fill="#a78bfa" font-size="20" letter-spacing="6">T-MINUS</text>
      <text x="920" y="252" text-anchor="middle" fill="#fff" font-size="52">00:01</text>
    </g>
    ${sparkle(860, 340, 14)}${sparkle(260, 330, 10, "#fff")}${sparkle(980, 80, 11, "#fff")}
  `),

  // What's new: three glowing cards float in orbit, a small rocket circles them.
  "whats-new": frame(`
    ${[[170, 150, -8, "#ffd166"], [410, 90, 4, "#4dd4ff"], [650, 170, -4, "#7cf0b5"]].map(([x, y, a, c]) => `
      <g transform="rotate(${a} ${x + 150} ${y + 90})">
        <rect x="${x}" y="${y}" width="300" height="180" rx="24" fill="#fff" fill-opacity=".1" stroke="#fff" stroke-opacity=".28" stroke-width="2"/>
        <circle cx="${x + 46}" cy="${y + 48}" r="22" fill="${c}"/>
        <rect x="${x + 84}" y="${y + 36}" width="160" height="12" rx="6" fill="#fff" fill-opacity=".7"/>
        <rect x="${x + 84}" y="${y + 58}" width="110" height="10" rx="5" fill="#fff" fill-opacity=".35"/>
        <rect x="${x + 30}" y="${y + 100}" width="240" height="10" rx="5" fill="#fff" fill-opacity=".25"/>
        <rect x="${x + 30}" y="${y + 122}" width="200" height="10" rx="5" fill="#fff" fill-opacity=".25"/>
        <rect x="${x + 30}" y="${y + 144}" width="90" height="16" rx="8" fill="${c}" fill-opacity=".9"/>
      </g>`).join("")}
    <use xlink:href="#rk" transform="translate(980 260) rotate(-30 26 150) scale(.55)"/>
    ${sparkle(130, 90, 20)}${sparkle(1000, 110, 22)}${sparkle(560, 420, 14, "#fff")}${sparkle(90, 380, 12, "#ff9ad5")}${sparkle(860, 410, 10, "#fff")}
  `),

  // Offer: a glowing coupon ticket with a big percent sign, confetti all round.
  offer: frame(`
    ${confetti(60, [40, 20, 1080, 460])}
    <circle cx="560" cy="240" r="230" fill="url(#glowB)"/>
    <g transform="rotate(-7 560 240)">
      <rect x="250" y="110" width="620" height="260" rx="30" fill="url(#ticket)" mask="url(#notch)"/>
      <line x1="690" y1="140" x2="690" y2="340" stroke="#fff" stroke-opacity=".7" stroke-width="4" stroke-dasharray="10 12"/>
      <g stroke="#fff" stroke-width="20" fill="none" stroke-linecap="round"><circle cx="420" cy="190" r="34"/><circle cx="560" cy="290" r="34"/><path d="M570 160L410 320"/></g>
      <g fill="#fff"><rect x="730" y="180" width="100" height="16" rx="8" opacity=".9"/><rect x="730" y="214" width="76" height="12" rx="6" opacity=".6"/><rect x="730" y="290" width="100" height="40" rx="12" opacity=".95"/></g>
    </g>
    ${sparkle(230, 90, 22)}${sparkle(930, 380, 20)}${sparkle(950, 90, 12, "#fff")}${sparkle(170, 360, 12, "#fff")}
  `, `<linearGradient id="ticket" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff6b9d"/><stop offset=".55" stop-color="#b35cf6"/><stop offset="1" stop-color="#6c4cf0"/></linearGradient>
     <mask id="notch"><rect width="${W}" height="${H}" fill="#fff"/><circle cx="250" cy="240" r="30" fill="#000"/><circle cx="870" cy="240" r="30" fill="#000"/><circle cx="690" cy="110" r="18" fill="#000"/><circle cx="690" cy="370" r="18" fill="#000"/></mask>`),

  // Waitlist invite: a boarding pass for launch day, the rocket about to leave. Last, so the older pictures keep their stars.
  "waitlist-invite": frame(`
    ${planet(120, 110, 46)}
    <circle cx="500" cy="250" r="260" fill="url(#glowA)"/>
    <path d="M880 520C900 440 930 380 960 330" stroke="#fff" stroke-opacity=".14" stroke-width="50" stroke-linecap="round" fill="none"/>
    <g transform="rotate(-5 480 245)">
      <rect x="170" y="116" width="620" height="264" rx="28" fill="#000" opacity=".28"/>
      <rect x="170" y="104" width="620" height="264" rx="28" fill="#fff" mask="url(#pass)"/>
      <path d="M170 164v-32a28 28 0 0 1 28-28h564a28 28 0 0 1 28 28v32z" fill="url(#body)" mask="url(#pass)"/>
      <line x1="620" y1="182" x2="620" y2="346" stroke="#cfc6ff" stroke-width="4" stroke-dasharray="8 11"/>
      <g font-family="Segoe UI, Arial, sans-serif" font-weight="800">
        <text x="204" y="144" fill="#fff" font-size="25" letter-spacing="5">BOARDING PASS</text>
        <text x="204" y="204" fill="#8d86a8" font-size="16" letter-spacing="3">DESTINATION</text>
        <text x="204" y="254" fill="#1c1540" font-size="46">Launch day</text>
        <text x="204" y="300" fill="#8d86a8" font-size="16" letter-spacing="3">BOARDING</text>
        <text x="204" y="332" fill="#5b3df5" font-size="26">Early access</text>
        <text x="410" y="300" fill="#8d86a8" font-size="16" letter-spacing="3">FARE</text>
        <text x="410" y="332" fill="#5b3df5" font-size="26">Free</text>
        <text x="705" y="204" text-anchor="middle" fill="#8d86a8" font-size="16" letter-spacing="3">SEAT</text>
        <text x="705" y="254" text-anchor="middle" fill="#1c1540" font-size="38">Yours</text>
      </g>
      <g fill="#1c1540">${[4, 8, 3, 6, 3, 9, 4, 5, 3, 8, 4, 6].reduce((a, w) => ({ x: a.x + w + 5, s: `${a.s}<rect x="${a.x}" y="286" width="${w}" height="48"/>` }), { x: 646, s: "" }).s}</g>
    </g>
    <use xlink:href="#rk" transform="translate(930 70) rotate(18 26 150) scale(1.15)"/>
    ${sparkle(850, 90, 18)}${sparkle(90, 330, 14)}${sparkle(1060, 330, 12, "#fff")}${sparkle(560, 50, 10, "#fff")}
  `, `<mask id="pass"><rect width="${W}" height="${H}" fill="#fff"/><circle cx="620" cy="104" r="18" fill="#000"/><circle cx="620" cy="368" r="18" fill="#000"/></mask>`),
};

for (const [name, svg] of Object.entries(scenes)) {
  await sharp(Buffer.from(svg)).jpeg({ quality: 86, mozjpeg: true }).toFile(`${OUT}${name}.jpg`);
  console.log("wrote", `public/email/${name}.jpg`);
}
