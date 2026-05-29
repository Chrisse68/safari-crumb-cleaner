/**
 * Build Script for SafariCrumbCleaner
 * 
 * Bundles background.js + popup + settings via esbuild.
 * Output is a dist/ folder ready for Safari Web Extension Converter or ZIP upload.
 * 
 * Usage:
 *   node scripts/build.js          # Build to dist/
 *   node scripts/build.js --watch  # Watch mode
 *   node scripts/build.js --zip    # Build + create dist.zip
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const args = process.argv.slice(2);
const isWatch = args.includes('--watch');
const shouldZip = args.includes('--zip');

const SRC = path.resolve(__dirname, '..', 'extension');
const DIST = path.resolve(__dirname, '..', 'dist');

// ── Clean ──
if (fs.existsSync(DIST)) {
  fs.rmSync(DIST, { recursive: true });
}

// ── Copy static files (everything except .js files, those get bundled) ──
function copyDir(src, dest) {
  if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(s, d);
    } else if (entry.isFile() && !entry.name.endsWith('.js')) {
      fs.copyFileSync(s, d);
    }
  }
}
console.log('📁 Copying static files...');
copyDir(SRC, DIST);
// Also copy .js files that are NOT entry points (e.g. nothing extra needed here)
// But we must remove source .js files from dist so they don't conflict with bundles
function removeJs(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) removeJs(p);
    else if (entry.isFile() && entry.name.endsWith('.js')) fs.unlinkSync(p);
  }
}
removeJs(DIST);

// ── Bundle with esbuild ──
const esbuild = require('esbuild');

const entryPoints = {
  'background': path.join(SRC, 'background.js'),
  'popup/popup': path.join(SRC, 'popup', 'popup.js'),
  'settings/settings': path.join(SRC, 'settings', 'settings.js')
};

const buildOptions = {
  entryPoints,
  outdir: DIST,
  bundle: true,
  minify: true,
  format: 'iife',
  globalName: undefined,
  plugins: [{
    name: 'resolve-preact',
    setup(build) {
      build.onResolve({ filter: /^preact$/ }, () => ({ path: require.resolve('preact') }));
      build.onResolve({ filter: /^preact\/hooks$/ }, () => ({ path: require.resolve('preact/hooks') }));
      build.onResolve({ filter: /^htm$/ }, () => ({ path: require.resolve('htm') }));
    }
  }]
};

async function main() {
  if (isWatch) {
    const ctx = await esbuild.context(buildOptions);
    await ctx.watch();
    console.log('✅ Watching for changes...');
  } else {
    await esbuild.build(buildOptions);
    console.log('✅ Bundle complete');

    if (shouldZip) {
      console.log('📦 Creating dist.zip...');
      const zipPath = path.resolve(__dirname, '..', 'dist.zip');
      if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);
      try {
        execSync(`cd "${DIST}" && zip -r "${zipPath}" .`, { stdio: 'inherit' });
        console.log(`✅ dist.zip created at ${zipPath}`);
      } catch {
        console.log('⚠️  zip command failed. Manual: cd dist && zip -r ../dist.zip .');
      }
    }
  }
}
main().catch(() => process.exit(1));