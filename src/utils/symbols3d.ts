/**
 * 3D-style artwork for the built-in election symbols. One SVG per symbol is shared by
 * the picker buttons, the canvas slips (PNG / PDF) and the A4 print sheet.
 */

type Stops = [light: string, mid: string, dark: string];

const radial = (id: string, [a, b, c]: Stops) =>
  `<radialGradient id="${id}" cx="35%" cy="28%" r="80%"><stop offset="0" stop-color="${a}"/><stop offset=".5" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient>`;

const linear = (id: string, [a, b, c]: Stops, x2 = 1, y2 = 1) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${a}"/><stop offset=".5" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;

const GOLD: Stops = ['#fff3b0', '#f5b82e', '#9a5b06'];

const shadow = (rx = 30) => `<ellipse cx="50" cy="91" rx="${rx}" ry="5" fill="#0f172a" opacity=".2"/>`;

const ART: Record<string, () => string> = {
  book: () => `<defs>${linear('c', ['#60a5fa', '#2563eb', '#1e3a8a'])}${linear('p', ['#ffffff', '#f8fafc', '#cbd5e1'], 1, 0)}${linear('q', ['#cbd5e1', '#f8fafc', '#ffffff'], 1, 0)}</defs>${shadow(38)}
<path d="M6 30Q28 20 50 32Q72 20 94 30V80Q72 72 50 86Q28 72 6 80Z" fill="url(#c)"/>
<path d="M11 24Q31 14 50 28V79Q31 66 11 73Z" fill="url(#p)"/>
<path d="M89 24Q69 14 50 28V79Q69 66 89 73Z" fill="url(#q)"/>
<path d="M50 28V79" stroke="#94a3b8" stroke-width="1.5"/>
<path d="M18 33Q31 28 43 35M18 43Q31 38 43 45M18 53Q31 48 43 55M57 35Q69 28 82 33M57 45Q69 38 82 43M57 55Q69 48 82 53" fill="none" stroke="#94a3b8" stroke-width="2" stroke-linecap="round"/>`,

  pen: () => `<defs>${linear('b', ['#93c5fd', '#2563eb', '#172554'], 0, 1)}${linear('g', GOLD, 0, 1)}</defs>${shadow()}
<g transform="rotate(-45 50 48)"><rect x="24" y="38" width="62" height="20" rx="9" fill="url(#b)"/>
<path d="M26 38L4 48L26 58Z" fill="url(#g)"/><path d="M4 48H18" stroke="#713f12" stroke-width="1.5"/>
<rect x="24" y="37" width="9" height="22" rx="2" fill="url(#g)"/><rect x="66" y="37" width="6" height="22" rx="2" fill="url(#g)"/>
<rect x="56" y="32" width="33" height="5" rx="2.5" fill="url(#g)"/>
<rect x="35" y="41" width="46" height="4" rx="2" fill="#fff" opacity=".55"/></g>`,

  glasses: () => `<defs>${radial('l', ['#e0f2fe', '#7dd3fc', '#0369a1'])}${linear('f', ['#64748b', '#1e293b', '#020617'], 0, 1)}</defs>${shadow(36)}
<path d="M11 50L20 25Q22 21 28 23M89 50L80 25Q78 21 72 23" fill="none" stroke="url(#f)" stroke-width="5" stroke-linecap="round"/>
<circle cx="28" cy="57" r="19" fill="url(#l)" stroke="url(#f)" stroke-width="6"/>
<circle cx="72" cy="57" r="19" fill="url(#l)" stroke="url(#f)" stroke-width="6"/>
<path d="M44 53Q50 45 56 53" fill="none" stroke="url(#f)" stroke-width="5" stroke-linecap="round"/>
<path d="M17 52Q20 44 29 43M61 52Q64 44 73 43" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".8"/>`,

  football: () => `<defs>${radial('b', ['#ffffff', '#e2e8f0', '#64748b'])}${radial('d', ['#475569', '#1e293b', '#020617'])}<clipPath id="k"><circle cx="50" cy="48" r="39"/></clipPath></defs>${shadow()}
<circle cx="50" cy="48" r="39" fill="url(#b)"/>
<g clip-path="url(#k)"><path d="M50 34L63 44L58 59H42L37 44Z" fill="url(#d)"/>
<path d="M50 34V17M63 44L79 38M58 59L68 74M42 59L32 74M37 44L21 38" stroke="#475569" stroke-width="2"/>
<path d="M40 7L50 17L60 7ZM88 27L79 38L92 47ZM80 75L68 74L65 90ZM20 75L32 74L35 90ZM12 27L21 38L8 47Z" fill="url(#d)"/></g>
<ellipse cx="34" cy="27" rx="12" ry="7" transform="rotate(-35 34 27)" fill="#fff" opacity=".75"/>`,

  mango: () => `<defs>${radial('m', ['#fef08a', '#f59e0b', '#b45309'])}${linear('g', ['#86efac', '#16a34a', '#14532d'])}</defs>${shadow(28)}
<path d="M48 22C80 18 92 52 74 74C58 93 28 92 18 74C7 52 24 25 48 22Z" fill="url(#m)"/>
<path d="M48 24Q48 14 54 8" fill="none" stroke="#713f12" stroke-width="4.5" stroke-linecap="round"/>
<path d="M51 16Q66 1 86 12Q73 31 51 16Z" fill="url(#g)"/><path d="M53 16Q68 12 82 13" fill="none" stroke="#dcfce7" stroke-width="1.2" opacity=".7"/>
<ellipse cx="33" cy="45" rx="7" ry="13" transform="rotate(30 33 45)" fill="#fff" opacity=".5"/>`,

  clock: () => `<defs>${linear('r', GOLD)}${radial('f', ['#ffffff', '#f8fafc', '#cbd5e1'])}</defs>${shadow()}
<rect x="43" y="3" width="14" height="11" rx="3" fill="url(#r)"/>
<circle cx="50" cy="50" r="40" fill="url(#r)"/><circle cx="50" cy="50" r="32" fill="url(#f)" stroke="#92400e" stroke-width="2"/>
<path d="M50 22V28M50 72V78M22 50H28M72 50H78" stroke="#334155" stroke-width="3.5" stroke-linecap="round"/>
<path d="M50 50V31M50 50L65 59" stroke="#0f172a" stroke-width="4.5" stroke-linecap="round"/><circle cx="50" cy="50" r="4.5" fill="#dc2626"/>
<path d="M25 42Q30 25 48 22" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".9"/>`,

  star: () => {
    const point = (i: number, r: number) => {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      return `${(50 + Math.cos(a) * r).toFixed(1)} ${(49 + Math.sin(a) * r).toFixed(1)}`;
    };
    // Ten facets meeting at the centre, alternately lit and shaded.
    const facets = Array.from(
      { length: 10 },
      (_, i) =>
        `<path d="M50 49L${point(i, i % 2 ? 19 : 45)}L${point(i + 1, i % 2 ? 45 : 19)}Z" fill="${i % 2 ? '#d97706' : '#fcd34d'}"/>`
    ).join('');
    return `${shadow(28)}${facets}<path d="M${Array.from({ length: 10 }, (_, i) => point(i, i % 2 ? 19 : 45)).join('L')}Z" fill="none" stroke="#92400e" stroke-width="1.5" stroke-linejoin="round"/>`;
  },

  lotus: () => {
    const petal = (angle: number, fill: string) =>
      `<path d="M50 76C30 60 32 34 50 14C68 34 70 60 50 76Z" transform="rotate(${angle} 50 76)" fill="url(#${fill})" stroke="#9d174d" stroke-width=".8"/>`;
    return `<defs>${linear('a', ['#fbcfe8', '#ec4899', '#9d174d'], 0, 1)}${linear('b', ['#fdf2f8', '#f9a8d4', '#db2777'], 0, 1)}${linear('g', ['#86efac', '#16a34a', '#14532d'], 0, 1)}</defs>${shadow(36)}
<ellipse cx="50" cy="80" rx="42" ry="10" fill="url(#g)"/>
${petal(-68, 'a')}${petal(68, 'a')}${petal(-36, 'a')}${petal(36, 'a')}${petal(0, 'b')}`;
  },

  lamp: () => `<defs>${linear('c', ['#fdba74', '#c2410c', '#7c2d12'], 0, 1)}${radial('o', ['#a16207', '#713f12', '#451a03'])}${radial('f', ['#fefce8', '#facc15', '#ea580c'])}</defs>${shadow(36)}
<circle cx="50" cy="32" r="28" fill="#fde047" opacity=".25"/>
<path d="M10 62Q16 90 50 90Q84 90 90 62Z" fill="url(#c)"/>
<ellipse cx="50" cy="62" rx="40" ry="10" fill="url(#o)" stroke="#fb923c" stroke-width="3"/>
<path d="M50 62C32 55 34 35 50 8C66 35 68 55 50 62Z" fill="url(#f)"/>
<path d="M50 58C42 53 43 43 50 32C57 43 58 53 50 58Z" fill="#fff" opacity=".85"/>
<path d="M19 72Q28 83 40 85" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".5"/>`,

  cup: () => `<defs>${linear('g', GOLD, 1, 0)}${linear('w', ['#a16207', '#713f12', '#422006'], 1, 0)}</defs>${shadow()}
<path d="M24 18C4 16 6 50 36 52M76 18C96 16 94 50 64 52" fill="none" stroke="url(#g)" stroke-width="7" stroke-linecap="round"/>
<path d="M22 10H78Q78 56 50 62Q22 56 22 10Z" fill="url(#g)"/>
<ellipse cx="50" cy="10" rx="28" ry="6" fill="#b45309" stroke="#fde68a" stroke-width="2.5"/>
<path d="M44 60H56L59 74H41Z" fill="url(#g)"/><rect x="31" y="73" width="38" height="8" rx="3" fill="url(#g)"/>
<rect x="27" y="80" width="46" height="11" rx="3" fill="url(#w)"/>
<path d="M32 20Q32 42 43 52" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" opacity=".65"/>`,
};

/** Data URL of the 3D artwork for a built-in symbol (falls back to the book). */
export function symbolImageUrl(symbolId: string): string {
  const art = ART[symbolId] || ART.book;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="320" height="320">${art()}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
