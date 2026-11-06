#!/usr/bin/env node
/**
 * Builds the web version of IOU as an installable, offline-capable PWA.
 *
 *   npm run build:web      → output in ./dist (ready to upload to Cloudflare)
 *
 * Steps:
 *  1. Check the Supabase variables are set (they're baked in at build time).
 *  2. `expo export --platform web` (also copies everything in ./public).
 *  3. Move dist/assets/node_modules/@expo/… → dist/assets/vendor/_expo/….
 *     Cloudflare Pages (and some other hosts) silently skip any folder called
 *     "node_modules" when uploading, which would break every icon in the app,
 *     and Cloudflare redirects URLs containing "@".
 *  4. Write dist/sw.js: the service worker plus the list of files to keep
 *     offline and a version number that changes whenever any file changes.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");

function fail(message) {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// 1. Environment variables
// ---------------------------------------------------------------------------
function readDotEnv() {
  const file = path.join(root, ".env");
  if (!fs.existsSync(file)) return {};
  const vars = {};
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = /^\s*([\w.]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (match) vars[match[1]] = match[2].replace(/^(['"])(.*)\1$/, "$2");
  }
  return vars;
}

const dotEnv = readDotEnv();
const missing = ["EXPO_PUBLIC_SUPABASE_URL", "EXPO_PUBLIC_SUPABASE_ANON_KEY"].filter(
  (name) => !process.env[name] && !dotEnv[name]
);
if (missing.length) {
  fail(
    `Missing ${missing.join(" and ")}.\n` +
      "  Locally: put them in the .env file.\n" +
      "  On Cloudflare: add them under Settings → Build → Variables and secrets."
  );
}

// ---------------------------------------------------------------------------
// 2. Expo export
// ---------------------------------------------------------------------------
fs.rmSync(dist, { recursive: true, force: true });
const exported = spawnSync("npx", ["expo", "export", "--platform", "web", "--output-dir", "dist"], {
  cwd: root,
  stdio: "inherit",
  shell: process.platform === "win32",
});
if (exported.status !== 0) fail("expo export failed (see the output above).");

// ---------------------------------------------------------------------------
// 3. assets/node_modules → assets/vendor
// ---------------------------------------------------------------------------
function listFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? listFiles(full) : [full];
  });
}
const toUrl = (file) => "/" + path.relative(dist, file).split(path.sep).join("/");

// Asset URLs that hosts handle badly:
//  - any "node_modules" folder is skipped by Cloudflare Pages uploads;
//  - "@" (scoped packages like @expo/…) gets redirected by Cloudflare to
//    "%40", costing an extra round trip per file.
// So /assets/node_modules/@expo/x.ttf becomes /assets/vendor/_expo/x.ttf.
// (npm package names can't start with "_", so nothing can clash.)
const ASSET_URL = /\/assets\/[A-Za-z0-9@._\-/]+/g;
const needsRewrite = (url) => url.includes("/node_modules/") || url.includes("/@");
const rewriteUrl = (url) => url.replace(/\/node_modules\//g, "/vendor/").replace(/\/@/g, "/_");

for (const file of listFiles(path.join(dist, "assets"))) {
  const url = toUrl(file);
  if (!needsRewrite(url)) continue;
  const target = path.join(dist, ...rewriteUrl(url).split("/"));
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.renameSync(file, target);
}
fs.rmSync(path.join(dist, "assets", "node_modules"), { recursive: true, force: true });

for (const file of listFiles(dist).filter((f) => /\.(js|css|html|json)$/.test(f))) {
  const text = fs.readFileSync(file, "utf8");
  const updated = text.replace(ASSET_URL, (url) => (needsRewrite(url) ? rewriteUrl(url) : url));
  if (updated !== text) fs.writeFileSync(file, updated);
}

// Sanity check: every /assets/… file the JavaScript mentions must exist.
const allFiles = listFiles(dist);
const jsFiles = allFiles.filter((f) => f.endsWith(".js"));
if (!jsFiles.some((f) => f.includes(`${path.sep}_expo${path.sep}`))) {
  fail("No JavaScript bundle found in dist/_expo — the export looks incomplete.");
}
for (const file of jsFiles) {
  const text = fs.readFileSync(file, "utf8");
  // Asset URLs appear in the bundle as quoted strings: "/assets/…/file.ttf"
  for (const [, url] of text.matchAll(/["'](\/assets\/[A-Za-z0-9@._\-/]+\.[A-Za-z0-9]+)["']/g)) {
    if (needsRewrite(url)) fail(`${toUrl(file)} still references ${url}`);
    if (!fs.existsSync(path.join(dist, ...url.split("/")))) {
      fail(`${toUrl(file)} references ${url}, which is not in dist/`);
    }
  }
}

const html = fs.readFileSync(path.join(dist, "index.html"), "utf8");
if (!/<script[^>]+_expo\/static\/js/.test(html)) {
  fail("dist/index.html does not load the app's JavaScript bundle.");
}
if (!html.includes('rel="manifest"')) {
  fail("dist/index.html is missing the web app manifest link (public/index.html).");
}

// ---------------------------------------------------------------------------
// 4. Service worker
// ---------------------------------------------------------------------------
// Never cached: files Cloudflare doesn't serve, the service worker itself,
// source maps, and the icon fonts the app doesn't use (it only uses
// Ionicons — any other font is still cached the first time it's used).
const NOT_CACHED = [
  /^\/(sw\.js|_headers|_redirects|\.assetsignore|metadata\.json|index\.html)$/,
  /\.map$/,
  /\/Fonts\/(?!Ionicons\.)[^/]+\.ttf$/,
  /\.DS_Store$/,
];

const urls = allFiles.map(toUrl).filter((url) => !NOT_CACHED.some((re) => re.test(url)));
const required = ["/", ...urls.filter((url) => /^\/_expo\/static\/(js|css)\//.test(url))];
const optional = urls.filter((url) => !required.includes(url)).sort();

// The version changes whenever any cached file changes.
const hash = createHash("sha256");
for (const url of [...required, ...optional]) {
  const file = url === "/" ? path.join(dist, "index.html") : path.join(dist, url);
  hash.update(url).update(fs.readFileSync(file));
}
const version = hash.digest("hex").slice(0, 12);

const template = fs.readFileSync(path.join(root, "scripts", "service-worker.js"), "utf8");
const manifest = JSON.stringify({ version, required, optional }, null, 2);
fs.writeFileSync(
  path.join(dist, "sw.js"),
  `// Generated by scripts/build-web.mjs — do not edit.\nself.__PRECACHE__ = ${manifest};\n\n${template}`
);

const sizeOf = (list) =>
  list.reduce((sum, url) => {
    const file = url === "/" ? path.join(dist, "index.html") : path.join(dist, url);
    return sum + fs.statSync(file).size;
  }, 0);
const mb = (bytes) => (bytes / 1024 / 1024).toFixed(2);

console.log(`
✔ Web build ready in ./dist
  Service worker version ${version}: ${required.length + optional.length} files ` +
  `(${mb(sizeOf([...required, ...optional]))} MB) saved for offline use.

  Preview locally:  npx wrangler dev        (then open http://localhost:8787)
  Deploy:           npx wrangler deploy
`);
