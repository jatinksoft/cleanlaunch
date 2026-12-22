/**
 * Launchevo artwork. The "L" is a launch tower seen from the side: its foot is the pad, and a rocket
 * lifts off it in flame and white smoke. Drawn on the wordmark grid (font-size 100, baseline y=96).
 * `ink` paints the L itself; pass "currentColor" to follow the text colour.
 */
const ROCKET_BODY = "M6 0C9.6 4.2 11 10 11 16.5V40l3.2 6.6V51H-2.2v-4.4L1 40V16.5C1 10 2.4 4.2 6 0z";

export function lArt(ink: string, id: string, rocket: [string, string, string] = ["#8b6cff", "#6c4cf0", "#4a2bc9"]) {
  return `<defs>
<linearGradient id="${id}r" x1="-2" y1="0" x2="14" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${rocket[0]}"/><stop offset=".55" stop-color="${rocket[1]}"/><stop offset="1" stop-color="${rocket[2]}"/></linearGradient>
<linearGradient id="${id}f" x1="0" y1="60" x2="0" y2="80" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff3c4"/><stop offset=".35" stop-color="#ffb547"/><stop offset="1" stop-color="#ff7a3d" stop-opacity="0"/></linearGradient>
<radialGradient id="${id}g" cx="41.5" cy="66" r="13" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffb547" stop-opacity=".35"/><stop offset="1" stop-color="#ffb547" stop-opacity="0"/></radialGradient>
<radialGradient id="${id}s" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#fff"/><stop offset=".7" stop-color="#f1eff4"/><stop offset="1" stop-color="#d9d5e0"/></radialGradient>
</defs>
<path d="M6 27h20v51h36v18H6z" fill="${ink}"/>
<path d="M26 44h3.5" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/>
<circle cx="41.5" cy="66" r="13" fill="url(#${id}g)"/>
<path d="M37.8 58.5C38.5 66 40 72 41.5 79 43 72 44.5 66 45.2 58.5z" fill="url(#${id}f)"/>
<g fill="url(#${id}s)"><circle cx="29.5" cy="76.4" r="2.6"/><circle cx="33.6" cy="75" r="3.6"/><circle cx="38.4" cy="73.6" r="4.4"/><circle cx="44.6" cy="73.4" r="4.6"/><circle cx="50" cy="74.8" r="3.8"/><circle cx="54.6" cy="76.4" r="2.8"/><circle cx="58.4" cy="77.2" r="1.9"/><circle cx="41.5" cy="70.6" r="3.2"/></g>
<g transform="translate(33 8) scale(1.4 1)"><path d="${ROCKET_BODY}" fill="url(#${id}r)"/><path d="M1 30.5h10v2.6H1z" fill="#fff" fill-opacity=".55"/><path d="M6 0C7.4 1.6 8.6 3.4 9.4 5.5H2.6C3.4 3.4 4.6 1.6 6 0z" fill="#fff" fill-opacity=".35"/></g>`;
}

/** The L's box on the wordmark grid. */
export const L_VIEWBOX = "4 6 60 90";

/**
 * Square app icon (64×64, no <svg> wrapper): the wordmark's own "L" (tower, rocket, flame, smoke) and its
 * "e" (site font, weight 900, brand colour), on white. Flat fills, no ids, so it can be inlined anywhere.
 */
export const ICON_SVG = `<rect width="64" height="64" rx="14" fill="#ffffff"/><g transform="translate(4.21 8.84) scale(0.4647)"><path d="M6 27h20v51h36v18H6z" fill="#1c1917"/><path d="M26 44h3.5" stroke="#1c1917" stroke-width="2.6" stroke-linecap="round"/><path d="M36.4 58.5C37.4 66 39.6 72.5 41.5 80 43.4 72.5 45.6 66 46.6 58.5z" fill="#ff9a3d"/><path d="M39 58.5C39.7 63.5 40.6 67.5 41.5 71.5 42.4 67.5 43.3 63.5 44 58.5z" fill="#ffe08a"/><g fill="#ffffff" stroke="#d6d1df" stroke-width=".6"><circle cx="30" cy="76" r="2.8"/><circle cx="34.6" cy="74.6" r="3.8"/><circle cx="48.4" cy="74.6" r="3.8"/><circle cx="53" cy="76" r="2.8"/></g><g fill="#ffffff"><circle cx="39.6" cy="73.4" r="4.4"/><circle cx="43.6" cy="73.4" r="4.4"/></g><g transform="translate(30.1 8) scale(1.9 1)"><path d="M6 0C9.6 4.2 11 10 11 16.5V40l3.2 6.6V51H-2.2v-4.4L1 40V16.5C1 10 2.4 4.2 6 0z" fill="#6c4cf0"/><path d="M1 16.5C1 10 2.4 4.2 6 0V51H-2.2v-4.4L1 40z" fill="#8f75ff"/><path d="M1 30.5h10v2.6H1z" fill="#fff" fill-opacity=".6"/></g><path transform="translate(62.09 96) scale(0.04675)" d="M469 -391Q480 -325 545 -287.5Q610 -250 717 -250Q866 -250 999 -307L999 -37Q844 25 623 25Q355 25 206 -112Q57 -249 57 -489Q57 -654 122.5 -780Q188 -906 316.5 -977.5Q445 -1049 600 -1049Q759 -1049 872 -987Q985 -925 1043.5 -813Q1102 -701 1102 -551L1102 -391L469 -391ZM725 -614Q725 -791 598 -791Q545 -791 509 -742.5Q473 -694 467 -614L725 -614Z" fill="#5b3df5"/></g>`;

/**
 * Same L with flat fills only (no gradient ids), for the inline site logo: a page shows the logo
 * several times and some copies sit in hidden menus, where url(#id) gradients would not resolve.
 */
export function lArtFlat(ink: string) {
  return `<path d="M6 27h20v51h36v18H6z" fill="${ink}"/>
<path d="M26 44h3.5" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/>
<path d="M36.4 58.5C37.4 66 39.6 72.5 41.5 80 43.4 72.5 45.6 66 46.6 58.5z" fill="#ff9a3d"/>
<path d="M39 58.5C39.7 63.5 40.6 67.5 41.5 71.5 42.4 67.5 43.3 63.5 44 58.5z" fill="#ffe08a"/>
<g fill="#ffffff" stroke="#d6d1df" stroke-width=".6"><circle cx="30" cy="76" r="2.8"/><circle cx="34.6" cy="74.6" r="3.8"/><circle cx="48.4" cy="74.6" r="3.8"/><circle cx="53" cy="76" r="2.8"/></g>
<g fill="#ffffff"><circle cx="39.6" cy="73.4" r="4.4"/><circle cx="43.6" cy="73.4" r="4.4"/></g>
<g transform="translate(30.1 8) scale(1.9 1)"><path d="${ROCKET_BODY}" fill="#6c4cf0"/><path d="M1 16.5C1 10 2.4 4.2 6 0V51H-2.2v-4.4L1 40z" fill="#8f75ff"/><path d="M1 30.5h10v2.6H1z" fill="#fff" fill-opacity=".6"/></g>`;
}
