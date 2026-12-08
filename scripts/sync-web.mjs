// Copies the web app from the repo root into www/, which Capacitor bundles into the APK.
import { copyFile, mkdir } from 'node:fs/promises';

const files = [
  'index.html',
  'styles.css',
  'app.js',
  'db.js',
  'tags.js',
  'nlp.js',
  'native.js', 'intro-gl.js',
  'anime.jpg',
  'sw.js',
  'manifest.webmanifest',
  'icon.svg',
  'icon-192.png',
  'icon-512.png',
  'maskable-512.png',
];

await mkdir('www', { recursive: true });
for (const f of files) await copyFile(f, `www/${f}`);
console.log(`copied ${files.length} web files into www/`);
