import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'public', 'assets', 'content-studio');
fs.mkdirSync(OUT_DIR, { recursive: true });

// 1. Copy brand logos
const logoCopies = [
  ['assets/travelapp_original.png', 'logo_travelapp.png'],
  ['assets/travelcab_original.png', 'logo_travelcab.png'],
  ['assets/experience_original.png', 'logo_experience.png'],
  ['assets/travelapp_blanco.png', 'logo_travelapp_white.png'],
  ['assets/travelcab_blanco.png', 'logo_travelcab_white.png'],
];

for (const [srcRel, destName] of logoCopies) {
  const srcPath = path.join(ROOT, srcRel);
  const destPath = path.join(OUT_DIR, destName);
  if (!fs.existsSync(srcPath)) {
    throw new Error(`Missing source logo: ${srcPath}`);
  }
  fs.copyFileSync(srcPath, destPath);
  console.log(`Copied ${srcRel} -> public/assets/content-studio/${destName}`);
}

// 2. Extract Travis 3D RGBA renders from SVGs (mask + RGB PNGs)
async function extractTravisFromSvg(svgRel, outName, options = {}) {
  const svgPath = path.join(ROOT, svgRel);
  const svgContent = fs.readFileSync(svgPath, 'utf8');
  const matches = [...svgContent.matchAll(/data:image\/png;base64,([A-Za-z0-9+/=]+)/g)];
  if (matches.length < 2) {
    throw new Error(`Expected at least 2 embedded PNGs in ${svgRel}, found ${matches.length}`);
  }

  const maskBuf = Buffer.from(matches[0][1], 'base64');
  const rgbBuf = Buffer.from(matches[1][1], 'base64');

  const rgbMeta = await sharp(rgbBuf).metadata();
  const width = rgbMeta.width;
  const height = rgbMeta.height;

  const alphaRaw = await sharp(maskBuf).resize(width, height).extractChannel(0).raw().toBuffer();
  const rgbRaw = await sharp(rgbBuf).removeAlpha().raw().toBuffer();

  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    rgba[i * 4] = rgbRaw[i * 3];
    rgba[i * 4 + 1] = rgbRaw[i * 3 + 1];
    rgba[i * 4 + 2] = rgbRaw[i * 3 + 2];
    rgba[i * 4 + 3] = alphaRaw[i];
  }

  const rgbaPng = await sharp(rgba, { raw: { width, height, channels: 4 } }).png().toBuffer();
  const trimmedPng = await sharp(rgbaPng).trim().png().toBuffer();

  let pipeline = sharp(trimmedPng);
  if (options.flop) {
    pipeline = pipeline.flop();
  }

  const outBuf = await pipeline
    .resize({ height: 900, withoutEnlargement: true })
    .png({ compressionLevel: 9 })
    .toBuffer();

  const outPath = path.join(OUT_DIR, outName);
  fs.writeFileSync(outPath, outBuf);
  const meta = await sharp(outBuf).metadata();
  console.log(`Generated ${outName}: ${meta.width}x${meta.height} (${outBuf.length} bytes)`);
  return outBuf;
}

await extractTravisFromSvg('public/assets/travis_casual.svg', 'travis_pointing_right.png');
const formalBuf = await extractTravisFromSvg('public/assets/travis_formal.svg', 'travis_presenting_left.png');
await extractTravisFromSvg('public/assets/travis_formal.svg', 'travis_presenting_right.png', { flop: true });
await extractTravisFromSvg('public/assets/travis_celular.svg', 'travis_phone.png');

console.log('Done extracting Content Studio assets.');
