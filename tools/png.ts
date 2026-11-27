// Tiny RGBA canvas + PNG encoder for synthetic snapshots (Node only, no deps).
import { deflateSync } from 'node:zlib';

export type RGB = [number, number, number];

export class Canvas {
  readonly data: Uint8Array;
  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.data = new Uint8Array(width * height * 4);
  }

  px(x: number, y: number, c: RGB, a = 1): void {
    const xi = Math.round(x);
    const yi = Math.round(y);
    if (xi < 0 || yi < 0 || xi >= this.width || yi >= this.height) return;
    const i = (yi * this.width + xi) * 4;
    const d = this.data;
    d[i] = Math.round((d[i] ?? 0) * (1 - a) + c[0] * a);
    d[i + 1] = Math.round((d[i + 1] ?? 0) * (1 - a) + c[1] * a);
    d[i + 2] = Math.round((d[i + 2] ?? 0) * (1 - a) + c[2] * a);
    d[i + 3] = 255;
  }

  verticalGradient(top: RGB, bottom: RGB): void {
    for (let y = 0; y < this.height; y++) {
      const t = y / (this.height - 1);
      const c: RGB = [0, 1, 2].map((k) => top[k]! + (bottom[k]! - top[k]!) * t) as RGB;
      for (let x = 0; x < this.width; x++) this.px(x, y, c);
    }
  }

  /** Fills a convex polygon using scanlines. */
  poly(points: Array<[number, number]>, c: RGB, a = 1): void {
    const ys = points.map((p) => p[1]);
    const minY = Math.max(0, Math.floor(Math.min(...ys)));
    const maxY = Math.min(this.height - 1, Math.ceil(Math.max(...ys)));
    for (let y = minY; y <= maxY; y++) {
      const xs: number[] = [];
      for (let i = 0; i < points.length; i++) {
        const [x1, y1] = points[i]!;
        const [x2, y2] = points[(i + 1) % points.length]!;
        if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) xs.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let x = Math.ceil(xs[k]!); x <= Math.floor(xs[k + 1]!); x++) this.px(x, y, c, a);
      }
    }
  }

  line(x1: number, y1: number, x2: number, y2: number, c: RGB, width = 1, a = 1): void {
    const len = Math.max(1, Math.hypot(x2 - x1, y2 - y1));
    for (let i = 0; i <= len; i++) {
      const x = x1 + ((x2 - x1) * i) / len;
      const y = y1 + ((y2 - y1) * i) / len;
      for (let dx = -width / 2; dx <= width / 2; dx++) for (let dy = -width / 2; dy <= width / 2; dy++) this.px(x + dx, y + dy, c, a);
    }
  }

  ring(cx: number, cy: number, r: number, c: RGB, width = 3): void {
    for (let y = -r - width; y <= r + width; y++) {
      for (let x = -r - width; x <= r + width; x++) {
        const d = Math.hypot(x, y);
        if (d >= r - width / 2 && d <= r + width / 2) this.px(cx + x, cy + y, c);
      }
    }
  }

  /** Isometric-looking box: front face, top face and side face with shading. */
  box(x: number, y: number, w: number, h: number, depth: number, c: RGB): void {
    const shade = (k: number): RGB => c.map((v) => Math.max(0, Math.min(255, Math.round(v * k)))) as RGB;
    const dx = depth * 0.7;
    const dy = -depth * 0.45;
    this.poly([[x, y], [x + dx, y + dy], [x + w + dx, y + dy], [x + w, y]], shade(1.18));
    this.poly([[x + w, y], [x + w + dx, y + dy], [x + w + dx, y + h + dy], [x + w, y + h]], shade(0.72));
    this.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], c);
    const edge = shade(0.55);
    this.line(x, y, x + w, y, edge);
    this.line(x, y + h, x + w, y + h, edge);
    this.line(x, y, x, y + h, edge);
    this.line(x + w, y, x + w, y + h, edge);
  }

  toPng(): Uint8Array {
    const raw = Buffer.alloc((this.width * 4 + 1) * this.height);
    for (let y = 0; y < this.height; y++) {
      raw[y * (this.width * 4 + 1)] = 0;
      Buffer.from(this.data.buffer, y * this.width * 4, this.width * 4).copy(raw, y * (this.width * 4 + 1) + 1);
    }
    const chunk = (type: string, body: Buffer): Buffer => {
      const len = Buffer.alloc(4);
      len.writeUInt32BE(body.length);
      const tb = Buffer.concat([Buffer.from(type, 'ascii'), body]);
      const crc = Buffer.alloc(4);
      crc.writeUInt32BE(crc32(tb));
      return Buffer.concat([len, tb, crc]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(this.width, 0);
    ihdr.writeUInt32BE(this.height, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 6; // RGBA
    const png = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk('IHDR', ihdr),
      chunk('IDAT', deflateSync(raw, { level: 9 })),
      chunk('IEND', Buffer.alloc(0)),
    ]);
    return new Uint8Array(png);
  }
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
