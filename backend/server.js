require("dotenv").config();
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const multer = require("multer");
const pdfParse = require("pdf-parse");
const natural = require("natural");
const pool = require("./db");
const authRoutes = require("./routes/auth");
const { requireAuth } = require("./middleware/auth");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(helmet());
app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
  })
);
app.use(express.json({ limit: "1mb" }));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use("/api", apiLimiter);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === "application/pdf") {
      cb(null, true);
    } else {
      cb(new Error("Only PDF resumes are allowed"));
    }
  },
});

app.get("/api/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    return res.json({ ok: true, db: "connected" });
  } catch (err) {
    console.error("Health check error:", err);
    return res.status(500).json({ ok: false, db: "disconnected" });
  }
});

app.use("/api/auth", authRoutes);

function extractKeywords(text) {
  const tokenizer = new natural.WordTokenizer();
  const tokens = tokenizer
    .tokenize((text || "").toLowerCase())
    .filter((w) => w.length > 2 && !/^\d+$/.test(w));
  return [...new Set(tokens)];
}

function computeScore(resumeText, jdText) {
  const tfidf = new natural.TfIdf();
  tfidf.addDocument(resumeText || "");
  tfidf.addDocument(jdText || "");

  const jdKeywords = extractKeywords(jdText).slice(0, 30);
  const resumeLower = (resumeText || "").toLowerCase();

  const matchedKeywords = jdKeywords.filter((k) => resumeLower.includes(k));
  const missingKeywords = jdKeywords.filter((k) => !resumeLower.includes(k));

  const score =
    jdKeywords.length === 0
      ? 0
      : Math.round((matchedKeywords.length / jdKeywords.length) * 100);

  return { score, matchedKeywords, missingKeywords };
}

app.post("/api/analyze", requireAuth, upload.single("resume"), async (req, res) => {
  const conn = await pool.getConnection();
  let creditDeducted = false;

  try {
    if (!req.file) {
      return res.status(400).json({ error: "Resume PDF is required" });
    }
    const jobDescription = (req.body.jobDescription || "").trim();
    if (!jobDescription) {
      return res.status(400).json({ error: "Job description is required" });
    }

    await conn.beginTransaction();

    const [debit] = await conn.query(
      "UPDATE users SET credits = credits - 1 WHERE id = ? AND credits > 0",
      [req.user.id]
    );
    if (debit.affectedRows === 0) {
      await conn.rollback();
      return res.status(402).json({ error: "No credits left. Buy a credit pack." });
    }
    creditDeducted = true;

    const parsed = await pdfParse(req.file.buffer);
    const resumeText = parsed.text || "";
    const { score, matchedKeywords, missingKeywords } = computeScore(
      resumeText,
      jobDescription
    );

    const [insertRes] = await conn.query(
      "INSERT INTO analyses (user_id, filename, score, missing_keywords) VALUES (?, ?, ?, ?)",
      [
        req.user.id,
        req.file.originalname,
        score,
        JSON.stringify(missingKeywords),
      ]
    );

    await conn.query(
      "INSERT INTO credit_transactions (user_id, delta, reason, reference_id) VALUES (?, -1, 'resume_analysis', ?)",
      [req.user.id, String(insertRes.insertId)]
    );

    const [userRows] = await conn.query(
      "SELECT credits FROM users WHERE id = ?",
      [req.user.id]
    );

    await conn.commit();

    return res.json({
      id: insertRes.insertId,
      filename: req.file.originalname,
      score,
      matchedKeywords,
      missingKeywords,
      remainingCredits: userRows[0]?.credits ?? 0,
    });
  } catch (err) {
    await conn.rollback();
    if (creditDeducted) {
      await pool
        .query("UPDATE users SET credits = credits + 1 WHERE id = ?", [req.user.id])
        .catch(() => {});
    }
    console.error("Analyze error:", err);
    return res.status(500).json({ error: err.message || "Analysis failed" });
  } finally {
    conn.release();
  }
});

app.get("/api/history", requireAuth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT id, filename, score, missing_keywords, created_at FROM analyses WHERE user_id = ? ORDER BY id DESC LIMIT 20",
      [req.user.id]
    );
    return res.json({ history: rows });
  } catch (err) {
    console.error("History error:", err);
    return res.status(500).json({ error: "Failed to fetch history" });
  }
});

app.listen(PORT, () => {
  console.log(`http://localhost:${PORT}`);
});