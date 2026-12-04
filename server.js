const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || "/data";
const DATA_FILE = path.join(DATA_DIR, "mods.json");
const ADMIN_CODE = process.env.ADMIN_CODE;

app.use(express.json({ limit: "1mb" }));
app.use(express.static(__dirname));

function readMods() {
  try { return JSON.parse(fs.readFileSync(DATA_FILE, "utf8")); }
  catch { return []; }
}
function writeMods(mods) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(mods, null, 2));
}
function isAdmin(req) {
  const token = req.get("x-admin-token");
  return token && process.env.ADMIN_SESSION_SECRET &&
    crypto.timingSafeEqual(Buffer.from(token), Buffer.from(process.env.ADMIN_SESSION_SECRET));
}

app.get("/api/mods", (_req, res) => res.json(readMods()));

app.post("/api/admin/login", (req, res) => {
  if (!ADMIN_CODE || req.body.code !== ADMIN_CODE) return res.status(401).json({ error: "Wrong admin code." });
  const token = crypto.randomBytes(32).toString("hex");
  process.env.ADMIN_SESSION_SECRET = token;
  res.json({ token });
});

app.post("/api/mods", (req, res) => {
  if (!isAdmin(req)) return res.status(401).json({ error: "Admin login required." });
  const { name, category, description, url } = req.body || {};
  if (!name || !url || !/^https?:\/\//i.test(url)) return res.status(400).json({ error: "Mod name and valid download URL required." });
  const mods = readMods();
  mods.unshift({ id: crypto.randomUUID(), name: String(name).slice(0, 100), category: String(category || "MOD").slice(0, 60), description: String(description || "").slice(0, 500), url: String(url).slice(0, 2000) });
  writeMods(mods);
  res.json(mods);
});

app.delete("/api/mods/:id", (req, res) => {
  if (!isAdmin(req)) return res.status(401).json({ error: "Admin login required." });
  const mods = readMods().filter(m => m.id !== req.params.id);
  writeMods(mods);
  res.json(mods);
});

app.listen(PORT, "0.0.0.0", () => console.log("VOID.LOL-MODS server listening on " + PORT));
