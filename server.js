const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || "/data";
const DATA_FILE = path.join(DATA_DIR, "mods.json");
const SITE_FILE = path.join(DATA_DIR, "site.json");
const ADMIN_CODE = process.env.ADMIN_CODE;
let adminToken = null;

app.use(express.json({ limit: "1mb" }));
app.use(express.static(__dirname));

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; }
}
function writeJson(file, data) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}
function readMods() { return readJson(DATA_FILE, []); }
function readSite() {
  return readJson(SITE_FILE, {
    siteName: "VOID.LOL-MODS",
    heroTitle: "Mods for your VR world.",
    tagline: "Browse community mods and tools. Download what you need and get back to your VR world.",
    footerText: "Community mod links · Download at your own discretion"
  });
}
function isAdmin(req) {
  const token = req.get("x-admin-token");
  return Boolean(token && adminToken && token.length === adminToken.length &&
    crypto.timingSafeEqual(Buffer.from(token), Buffer.from(adminToken)));
}
function adminOnly(req, res, next) {
  if (!isAdmin(req)) return res.status(401).json({ error: "Admin login required." });
  next();
}
function validUrl(value) {
  try { const u = new URL(value); return u.protocol === "https:" || u.protocol === "http:"; }
  catch { return false; }
}

app.get("/api/mods", (_req, res) => res.json(readMods()));
app.get("/api/site", (_req, res) => res.json(readSite()));

app.post("/api/admin/login", (req, res) => {
  if (!ADMIN_CODE || typeof req.body.code !== "string" || req.body.code !== ADMIN_CODE)
    return res.status(401).json({ error: "Wrong admin code." });
  adminToken = crypto.randomBytes(32).toString("hex");
  res.json({ token: adminToken });
});

app.post("/api/mods", adminOnly, (req, res) => {
  const { name, category, description, url } = req.body || {};
  if (!name || !validUrl(url)) return res.status(400).json({ error: "Mod name and valid download URL required." });
  const mods = readMods();
  mods.unshift({ id: crypto.randomUUID(), name: String(name).slice(0, 100), category: String(category || "MOD").slice(0, 60), description: String(description || "").slice(0, 500), url: String(url).slice(0, 2000) });
  writeJson(DATA_FILE, mods);
  res.json(mods);
});

app.put("/api/mods/:id", adminOnly, (req, res) => {
  const { name, category, description, url } = req.body || {};
  if (!name || !validUrl(url)) return res.status(400).json({ error: "Mod name and valid download URL required." });
  const mods = readMods();
  const index = mods.findIndex(m => m.id === req.params.id);
  if (index < 0) return res.status(404).json({ error: "Mod not found." });
  mods[index] = { ...mods[index], name: String(name).slice(0, 100), category: String(category || "MOD").slice(0, 60), description: String(description || "").slice(0, 500), url: String(url).slice(0, 2000) };
  writeJson(DATA_FILE, mods);
  res.json(mods);
});

app.delete("/api/mods/:id", adminOnly, (req, res) => {
  const mods = readMods().filter(m => m.id !== req.params.id);
  writeJson(DATA_FILE, mods);
  res.json(mods);
});

app.put("/api/site", adminOnly, (req, res) => {
  const current = readSite();
  const input = req.body || {};
  const site = {
    siteName: String(input.siteName || current.siteName).slice(0, 70),
    heroTitle: String(input.heroTitle || current.heroTitle).slice(0, 120),
    tagline: String(input.tagline || current.tagline).slice(0, 300),
    footerText: String(input.footerText || current.footerText).slice(0, 180)
  };
  writeJson(SITE_FILE, site);
  res.json(site);
});

app.listen(PORT, "0.0.0.0", () => console.log("VOID.LOL-MODS server listening on " + PORT));
