/**
 * 运行此脚本生成扩展图标（需要 Node.js 环境）
 * node generate-icons.js
 */
const fs = require('fs');
const path = require('path');

const iconsDir = path.join(__dirname, 'icons');
if (!fs.existsSync(iconsDir)) fs.mkdirSync(iconsDir);

// 生成 SVG 图标内容
function makeSVG(size) {
  const r = size / 2;
  const stroke = Math.max(2, size / 12);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${size * 0.2}" fill="#7c6af7"/>
  <circle cx="${r}" cy="${r}" r="${r * 0.55}" fill="none" stroke="white" stroke-width="${stroke}" stroke-dasharray="${r * 0.9} ${r * 0.5}" stroke-linecap="round"/>
  <polygon points="${r},${r * 0.45} ${r * 1.3},${r * 0.8} ${r * 0.7},${r * 0.8}" fill="white"/>
</svg>`;
}

[16, 48, 128].forEach(size => {
  const svgPath = path.join(iconsDir, `icon${size}.svg`);
  const pngPath = path.join(iconsDir, `icon${size}.png`);
  fs.writeFileSync(svgPath, makeSVG(size));
  console.log(`生成 SVG: ${svgPath}`);
  console.log(`提示: 请将 ${svgPath} 转换为 PNG 保存到 ${pngPath}`);
  console.log(`  或使用 Inkscape: inkscape --export-png=${pngPath} --export-width=${size} ${svgPath}`);
});

console.log('\n也可以直接在 manifest.json 中使用 SVG（部分浏览器支持）');
