// Converts a TTF into a three.js typeface JSON (only the glyphs the 3D title needs).
import fs from 'node:fs';
import opentype from 'opentype.js';
const [,, src, out] = process.argv;
const font = opentype.parse(fs.readFileSync(src).buffer);
const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789&-·./ ';
const scale = (1000 * 100) / ((font.unitsPerEm || 2048) * 72);
const result = { glyphs: {}, familyName: font.names.fontFamily?.en || 'Font', ascender: Math.round(font.ascender * scale),
  descender: Math.round(font.descender * scale), underlinePosition: 0, underlineThickness: 0,
  boundingBox: { yMin: 0, xMin: 0, yMax: 0, xMax: 0 }, resolution: 1000, original_font_information: {} };
for (const ch of chars) {
  const g = font.charToGlyph(ch);
  const token = { ha: Math.round(g.advanceWidth * scale), x_min: Math.round((g.xMin || 0) * scale), x_max: Math.round((g.xMax || 0) * scale), o: '' };
  for (const c of g.path.commands) {
    const t = c.type.toLowerCase(); if (t === 'z') continue;
    const r = v => Math.round(v * scale);
    if (t === 'c') token.o += `b ${r(c.x)} ${r(c.y)} ${r(c.x1)} ${r(c.y1)} ${r(c.x2)} ${r(c.y2)} `;
    else if (t === 'q') token.o += `q ${r(c.x)} ${r(c.y)} ${r(c.x1)} ${r(c.y1)} `;
    else token.o += `${t} ${r(c.x)} ${r(c.y)} `;
  }
  result.glyphs[ch] = token;
}
fs.writeFileSync(out, JSON.stringify(result));
console.log('wrote', out, Object.keys(result.glyphs).length, 'glyphs');
