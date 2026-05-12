/**
 * 纯 Node.js 生成简单 PNG 图标（无外部依赖）
 * 使用最小 PNG 格式：RGBA 像素数据 + zlib 压缩
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function writePNG(filePath, size, drawFn) {
  const pixels = new Uint8Array(size * size * 4); // RGBA

  // 绘制每个像素
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = drawFn(x, y, size);
      const i = (y * size + x) * 4;
      pixels[i]     = r;
      pixels[i + 1] = g;
      pixels[i + 2] = b;
      pixels[i + 3] = a;
    }
  }

  // 构建 PNG 原始数据（每行前加 filter byte 0）
  const rawRows = [];
  for (let y = 0; y < size; y++) {
    rawRows.push(0); // filter type: None
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      rawRows.push(pixels[i], pixels[i+1], pixels[i+2], pixels[i+3]);
    }
  }

  const rawData = Buffer.from(rawRows);
  const compressed = zlib.deflateSync(rawData, { level: 9 });

  // PNG chunks
  function crc32(buf) {
    let crc = 0xFFFFFFFF;
    const table = crc32.table || (crc32.table = (() => {
      const t = new Uint32Array(256);
      for (let i = 0; i < 256; i++) {
        let c = i;
        for (let j = 0; j < 8; j++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        t[i] = c;
      }
      return t;
    })());
    for (let i = 0; i < buf.length; i++) crc = table[(crc ^ buf[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  function chunk(type, data) {
    const typeBytes = Buffer.from(type, 'ascii');
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const crcBuf = Buffer.concat([typeBytes, data]);
    const crcVal = Buffer.alloc(4); crcVal.writeUInt32BE(crc32(crcBuf));
    return Buffer.concat([len, typeBytes, data, crcVal]);
  }

  // IHDR
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // color type: RGBA
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const png = Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', compressed),
    chunk('IEND', Buffer.alloc(0))
  ]);

  fs.writeFileSync(filePath, png);
}

// ===== 绘制函数 =====

function drawIcon(x, y, size) {
  const cx = size / 2, cy = size / 2;
  const r = size / 2;

  // 圆角矩形背景（紫色 #7c6af7）
  const rx = size * 0.2;
  const inRect = x >= rx && x <= size - rx && y >= 0 && y <= size;
  const inRectV = y >= rx && y <= size - rx && x >= 0 && x <= size;
  const corner = (dx, dy) => Math.sqrt(dx*dx + dy*dy) <= rx;
  const inCorner =
    corner(Math.max(0, rx - x), Math.max(0, rx - y)) ||
    corner(Math.max(0, x - (size - rx)), Math.max(0, rx - y)) ||
    corner(Math.max(0, rx - x), Math.max(0, y - (size - rx))) ||
    corner(Math.max(0, x - (size - rx)), Math.max(0, y - (size - rx)));

  const inBg = (inRect || inRectV) && !inCorner;
  if (!inBg) return [0, 0, 0, 0]; // 透明

  // 圆形箭头（白色）
  const dx = x - cx, dy = y - cy;
  const dist = Math.sqrt(dx*dx + dy*dy);
  const outerR = r * 0.62, innerR = r * 0.38, lineW = r * 0.12;

  // 圆弧（270度，留缺口在右上）
  const angle = Math.atan2(dy, dx); // -π to π
  const inRing = dist >= innerR && dist <= outerR;
  const gapStart = -Math.PI * 0.1, gapEnd = Math.PI * 0.5;
  const inGap = angle >= gapStart && angle <= gapEnd;
  if (inRing && !inGap) return [255, 255, 255, 255];

  // 箭头三角形（指向右下）
  const arrowCx = cx + outerR * Math.cos(gapEnd - 0.1);
  const arrowCy = cy + outerR * Math.sin(gapEnd - 0.1);
  const arrowSize = r * 0.28;
  const adx = x - arrowCx, ady = y - arrowCy;
  // 旋转到箭头方向
  const arrowAngle = gapEnd + Math.PI / 2;
  const rx2 = adx * Math.cos(-arrowAngle) - ady * Math.sin(-arrowAngle);
  const ry2 = adx * Math.sin(-arrowAngle) + ady * Math.cos(-arrowAngle);
  if (ry2 >= 0 && ry2 <= arrowSize && Math.abs(rx2) <= arrowSize * (1 - ry2 / arrowSize)) {
    return [255, 255, 255, 255];
  }

  return [124, 106, 247, 255]; // 背景色
}

// 生成三种尺寸
const iconsDir = path.join(__dirname, 'icons');
if (!fs.existsSync(iconsDir)) fs.mkdirSync(iconsDir);

[16, 48, 128].forEach(size => {
  const outPath = path.join(iconsDir, `icon${size}.png`);
  writePNG(outPath, size, drawIcon);
  console.log(`✓ 生成 ${outPath} (${size}x${size})`);
});
