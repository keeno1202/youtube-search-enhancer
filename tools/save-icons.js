// Run: node tools/save-icons.js
// Generates icon PNGs from canvas drawing

const { createCanvas } = (() => {
  // Use built-in approach: generate via data URL then decode
  // This script outputs base64 for each icon size
  return { createCanvas: null };
})();

const fs = require('fs');
const path = require('path');

// Base64 icon data (paste from browser)
const iconData = JSON.parse(fs.readFileSync(path.join(__dirname, 'icon-data.json'), 'utf8'));

const outDir = path.join(__dirname, '..', 'icons');

for (const [size, b64] of Object.entries(iconData)) {
  const filePath = path.join(outDir, `icon${size}.png`);
  fs.writeFileSync(filePath, Buffer.from(b64, 'base64'));
  console.log(`Saved ${filePath}`);
}
