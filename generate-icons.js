#!/usr/bin/env node

const sharp = require("sharp");
const toIco = require("to-ico");
const fs = require("fs");
const path = require("path");

const input = process.argv[2];
const defaultOutputDir = input ? path.join(".", "generated", path.basename(input, path.extname(input))) : "./generated/favicon-output";
const outputDir = process.argv[3] || defaultOutputDir;

if (!input) {
  console.error("Usage: node generate-icons.js <input-image> [output-dir]");
  console.error("Example: node generate-icons.js icon-1800x1800.png ./public");
  process.exit(1);
}

if (!fs.existsSync(input)) {
  console.error(`File not found: ${input}`);
  process.exit(1);
}

const MIN_SIZE = 512;

async function validateInput() {
  const meta = await sharp(input).metadata();
  if (!meta.width || !meta.height) {
    console.error("Could not read image dimensions.");
    process.exit(1);
  }
  if (meta.width < MIN_SIZE || meta.height < MIN_SIZE) {
    console.error(
      `Input image is ${meta.width}x${meta.height}. Minimum required size is ${MIN_SIZE}x${MIN_SIZE} to avoid blurry output.`
    );
    process.exit(1);
  }
}

fs.mkdirSync(outputDir, { recursive: true });

const out = (filename) => path.join(outputDir, filename);

async function resize(size, filename) {
  await sharp(input).resize(size, size).png().toFile(out(filename));
  console.log(`  ${filename} (${size}x${size})`);
}

async function generateOgImage() {
  const iconSize = 400;
  const width = 1200;
  const height = 630;

  const icon = await sharp(input).resize(iconSize, iconSize).png().toBuffer();

  await sharp({
    create: { width, height, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } },
  })
    .composite([{ input: icon, left: Math.floor((width - iconSize) / 2), top: Math.floor((height - iconSize) / 2) }])
    .png()
    .toFile(out("og-image.png"));

  console.log(`  og-image.png (${width}x${height}) — icon centered on white background`);
}

async function generateFavIco() {
  const sizes = [16, 32, 48];
  const buffers = await Promise.all(
    sizes.map((s) => sharp(input).resize(s, s).png().toBuffer())
  );
  const ico = await toIco(buffers);
  fs.writeFileSync(out("favicon.ico"), ico);
  console.log(`  favicon.ico (16, 32, 48px combined)`);
}

async function generateWebManifest() {
  const manifest = {
    name: "My App",
    short_name: "App",
    icons: [
      { src: "/web-app-manifest-192x192.png", sizes: "192x192", type: "image/png" },
      { src: "/web-app-manifest-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    theme_color: "#ffffff",
    background_color: "#ffffff",
    display: "standalone",
  };
  fs.writeFileSync(out("site.webmanifest"), JSON.stringify(manifest, null, 2));
  console.log(`  site.webmanifest`);
}

function printHtmlSnippet() {
  const snippet = `<!-- Paste this inside your <head> -->

<!-- Favicon -->
<link rel="icon" type="image/x-icon" href="/favicon.ico" />
<link rel="icon" type="image/png" sizes="96x96" href="/favicon-96x96.png" />

<!-- iOS home screen -->
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />

<!-- PWA -->
<link rel="manifest" href="/site.webmanifest" />

<!-- Social sharing (WhatsApp, Slack, iMessage, etc.) -->
<meta property="og:image" content="/og-image.png" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:title" content="My App" />
<meta property="og:description" content="My app description" />`;

  fs.writeFileSync(out("html-snippet.html"), snippet);
  console.log(`  html-snippet.html — copy-paste ready <head> tags`);
}

async function main() {
  await validateInput();

  console.log(`\nGenerating icons from: ${input}`);
  console.log(`Output directory: ${outputDir}\n`);

  await Promise.all([
    resize(16, "favicon-16x16.png"),
    resize(32, "favicon-32x32.png"),
    resize(96, "favicon-96x96.png"),
    resize(180, "apple-touch-icon.png"),
    resize(192, "web-app-manifest-192x192.png"),
    resize(512, "web-app-manifest-512x512.png"),
    generateOgImage(),
    generateFavIco(),
    generateWebManifest(),
  ]);

  printHtmlSnippet();

  console.log(`\nDone! All files saved to: ${outputDir}`);
  console.log(`\nIMPORTANT: Open ${outputDir}/site.webmanifest and update "name", "short_name", "theme_color", and "background_color" before deploying.`);
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
