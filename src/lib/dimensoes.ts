import { readFileSync } from 'node:fs';

// Lê as dimensões de uma imagem de public/ (JPEG, PNG, WebP) no momento da compilação.
// Serve para pôr width/height nas <img> e evitar que a página "salte" ao carregar.
export function dimensoes(caminho?: string): { width: number; height: number } | undefined {
  if (!caminho) return undefined;
  try {
    const b = readFileSync('./public' + (caminho.startsWith('/') ? caminho : '/' + caminho));
    // SVG: usa o viewBox (ou width/height)
    if (/\.svg$/i.test(caminho)) {
      const t = b.toString('utf8', 0, 2000);
      const vb = t.match(/viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
      if (vb) return { width: Math.round(parseFloat(vb[1])), height: Math.round(parseFloat(vb[2])) };
      const w = t.match(/<svg[^>]*\swidth\s*=\s*["']([\d.]+)/i), h = t.match(/<svg[^>]*\sheight\s*=\s*["']([\d.]+)/i);
      return w && h ? { width: Math.round(parseFloat(w[1])), height: Math.round(parseFloat(h[1])) } : undefined;
    }
    // PNG
    if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
    // JPEG: procura o marcador SOFn
    if (b[0] === 0xff && b[1] === 0xd8) {
      let i = 2;
      while (i + 9 < b.length) {
        if (b[i] !== 0xff) { i++; continue; }
        const m = b[i + 1];
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) };
        i += 2 + b.readUInt16BE(i + 2);
      }
    }
    // WebP
    if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
      const t = b.toString('ascii', 12, 16);
      if (t === 'VP8X') return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
      if (t === 'VP8L') { const v = b.readUInt32LE(21); return { width: (v & 0x3fff) + 1, height: ((v >> 14) & 0x3fff) + 1 }; }
      if (t === 'VP8 ') return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
    }
  } catch {}
  return undefined;
}
