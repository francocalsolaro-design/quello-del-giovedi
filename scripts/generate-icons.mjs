// Genera icone e splash screen della PWA a partire dal logo vettoriale.
// Uso: node scripts/generate-icons.mjs
import sharp from "sharp";
import { mkdir, writeFile } from "node:fs/promises";

const LIME = "#c6ff3d";
const INK = "#0b0d0c";

// Marchio: pallone stilizzato (anello, pentagono centrale, pentagoni di bordo e cuciture)
let clipSeq = 0;
function pentagon(cx, cy, rad, rotDeg) {
  const pts = [];
  for (let i = 0; i < 5; i++) {
    const a = (rotDeg + i * 72) * (Math.PI / 180);
    pts.push([cx + rad * Math.cos(a), cy + rad * Math.sin(a)]);
  }
  return pts;
}
const fmt = (pts) => pts.map((p) => p.map((v) => v.toFixed(2)).join(",")).join(" ");
function markPaths(cx, cy, r, stroke) {
  const id = `ball${clipSeq++}`;
  const pr = r * 0.3; // raggio pentagono
  const center = pentagon(cx, cy, pr, -90);
  const seam = (stroke * 0.5).toFixed(2);
  let outer = "";
  let lines = "";
  for (let i = 0; i < 5; i++) {
    const a = (-90 + i * 72) * (Math.PI / 180);
    const ox = cx + r * 1.02 * Math.cos(a), oy = cy + r * 1.02 * Math.sin(a);
    const op = pentagon(ox, oy, pr * 0.95, -90 + i * 72 + 180);
    outer += `<polygon points="${fmt(op)}" fill="#c6ff3d"/>`;
    // cucitura dal vertice centrale al pentagono esterno
    const [vx, vy] = center[i];
    const [tx, ty] = op[0];
    lines += `<line x1="${vx.toFixed(2)}" y1="${vy.toFixed(2)}" x2="${tx.toFixed(2)}" y2="${ty.toFixed(2)}" stroke="#c6ff3d" stroke-width="${seam}"/>`;
  }
  return `<defs><clipPath id="${id}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath></defs>
<g clip-path="url(#${id})">${outer}${lines}</g>
<polygon points="${fmt(center)}" fill="#c6ff3d"/>
<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#c6ff3d" stroke-width="${stroke}"/>`;
}

function iconSvg(size, { padding = 0.2, rounded = true } = {}) {
  const r = (size * (1 - padding * 2)) / 2;
  const stroke = size * 0.055;
  const rx = rounded ? size * 0.22 : 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
<rect width="${size}" height="${size}" rx="${rx}" fill="${INK}"/>
<rect x="${size * 0.02}" y="${size * 0.02}" width="${size * 0.96}" height="${size * 0.96}" rx="${rx * 0.9}" fill="none" stroke="#1c211e" stroke-width="${size * 0.012}"/>
${markPaths(size / 2, size / 2, r, stroke)}
</svg>`;
}

function splashSvg(w, h) {
  const s = Math.min(w, h);
  const r = s * 0.16;
  const cy = h * 0.42;
  const fs = s * 0.085;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<rect width="${w}" height="${h}" fill="${INK}"/>
${markPaths(w / 2, cy, r, r * 0.16)}
<text x="${w / 2}" y="${cy + r + fs * 1.6}" font-family="Inter Display" font-weight="900" font-size="${fs * 0.55}" fill="#96a19b" text-anchor="middle" letter-spacing="${fs * 0.12}">QUELLI DEL</text>
<text x="${w / 2}" y="${cy + r + fs * 2.7}" font-family="Inter Display" font-weight="900" font-size="${fs}" fill="#f1f4f2" text-anchor="middle" letter-spacing="${fs * 0.04}">GIOVEDÌ</text>
<rect x="${w / 2 - s * 0.06}" y="${cy + r + fs * 3.2}" width="${s * 0.12}" height="${s * 0.008}" rx="${s * 0.004}" fill="${LIME}"/>
</svg>`;
}

// Dimensioni splash iOS più comuni (pixel reali, verticale) con device-width/height in punti e ratio
const SPLASH = [
  [1290, 2796, 430, 932, 3], // iPhone 14/15/16 Pro Max, 15/16 Plus
  [1179, 2556, 393, 852, 3], // iPhone 14/15/16 Pro, 15/16
  [1284, 2778, 428, 926, 3], // iPhone 12/13 Pro Max, 14 Plus
  [1170, 2532, 390, 844, 3], // iPhone 12/13/14
  [1125, 2436, 375, 812, 3], // iPhone X/XS/11 Pro, 12/13 mini
  [1242, 2688, 414, 896, 3], // iPhone XS Max/11 Pro Max
  [828, 1792, 414, 896, 2],  // iPhone XR/11
  [750, 1334, 375, 667, 2],  // iPhone SE 2/3, 8
  [1320, 2868, 440, 956, 3], // iPhone 16 Pro Max
  [1206, 2622, 402, 874, 3], // iPhone 16 Pro
  [1640, 2360, 820, 1180, 2], // iPad Air
  [2048, 2732, 1024, 1366, 2], // iPad Pro 12.9
];

await mkdir("public/icons", { recursive: true });
await mkdir("public/splash", { recursive: true });

const png = (svg, out) => sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(out);

await writeFile("public/icons/logo.svg", iconSvg(512));
await png(iconSvg(192), "public/icons/icon-192.png");
await png(iconSvg(512), "public/icons/icon-512.png");
await png(iconSvg(512, { padding: 0.28, rounded: false }), "public/icons/maskable-512.png");
await png(iconSvg(180, { rounded: false }), "src/app/apple-icon.png");
await png(iconSvg(64), "src/app/icon.png");

const links = [];
for (const [w, h, dw, dh, ratio] of SPLASH) {
  const name = `splash-${w}x${h}.png`;
  await png(splashSvg(w, h), `public/splash/${name}`);
  links.push({ url: `/splash/${name}`, media: `(device-width: ${dw}px) and (device-height: ${dh}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)` });
}
await writeFile("src/lib/splash.json", JSON.stringify(links, null, 2) + "\n");
console.log(`Icone e ${links.length} splash generati.`);
