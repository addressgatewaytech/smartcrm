// Recruitment — a simple candidate list with a per-candidate interview status. Deliberately
// minimal (no interview dates/notes, no Kanban) per what was actually asked for; modeled on
// tenants.routes.js for the list+create+update+delete shape.
const express = require("express");
const { query } = require("../config/db");
const { requireAuth } = require("../middleware/auth");
const { requireRole } = require("../middleware/roles");
const { nextId } = require("../utils/helpers");

const router = express.Router();
router.use(requireAuth);
router.use(requireRole(["admin_like", "hr"]));

router.get("/", async (req, res) => {
  res.json(await query("SELECT * FROM candidates ORDER BY created_at DESC"));
});

router.post("/", async (req, res) => {
  const { name, position, mobile, email } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: "name is required" });
  const id = nextId("CD");
  await query(
    "INSERT INTO candidates (id, name, position, mobile, email, created_by) VALUES (?,?,?,?,?,?)",
    [id, name.trim(), position || null, mobile || null, email || null, req.user.id]
  );
  res.status(201).json({ id });
});

router.patch("/:id", async (req, res) => {
  const [row] = await query("SELECT id FROM candidates WHERE id = ?", [req.params.id]);
  if (!row) return res.status(404).json({ error: "Not found" });
  const b = req.body;
  const fields = [];
  const params = [];
  for (const [col, key] of [["name", "name"], ["position", "position"], ["mobile", "mobile"], ["email", "email"], ["status", "status"]]) {
    if (b[key] !== undefined) { fields.push(`${col} = ?`); params.push(b[key]); }
  }
  if (!fields.length) return res.status(400).json({ error: "Nothing to update" });
  params.push(req.params.id);
  await query(`UPDATE candidates SET ${fields.join(", ")} WHERE id = ?`, params);
  res.json({ ok: true });
});

router.delete("/:id", async (req, res) => {
  await query("DELETE FROM candidates WHERE id = ?", [req.params.id]);
  res.json({ ok: true });
});

module.exports = router;
