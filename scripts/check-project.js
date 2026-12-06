import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = process.cwd();
const jsFiles = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", ".git"].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (full.endsWith(".js")) jsFiles.push(full);
  }
}
walk(root);
for (const file of jsFiles) execFileSync(process.execPath, ["--check", file], { stdio: "inherit" });
JSON.parse(fs.readFileSync(path.join(root, "manifest.webmanifest"), "utf8"));
const sw = fs.readFileSync(path.join(root, "service-worker.js"), "utf8");
const match = sw.match(/const APP_SHELL = \[(.*?)\];/s);
if (!match) throw new Error("Service worker app shell list not found.");
const assets = [...match[1].matchAll(/"([^"]+)"/g)].map(item => item[1]);
for (const asset of assets) {
  const relative = asset === "./" ? "index.html" : asset.replace(/^\.\//, "");
  if (!fs.existsSync(path.join(root, relative))) throw new Error(`Missing app-shell asset: ${asset}`);
}
console.log(`Static checks passed: ${jsFiles.length} JavaScript files, manifest JSON, ${assets.length} app-shell assets.`);
