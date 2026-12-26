const express = require('express');
const cors = require('cors');
const multer = require('multer');
const pdfParse = require('pdf-parse');
const natural = require('natural');
const db = require('./db');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

const upload = multer({ storage: multer.memoryStorage() });
const STOPWORDS = new Set([
  'and', 'the', 'is', 'in', 'at', 'of', 'a', 'an', 'to', 'for', 'with',
  'on', 'as', 'by', 'this', 'that', 'will', 'are', 'have', 'from', 'your',
  'work', 'team', 'experience'
]);

const tokenize = (text) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9\s\+\#]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));

function scoreMatch(resumeText, jdText) {
  const tfidf = new natural.TfIdf();
  const r = tokenize(resumeText).join(' ');
  const j = tokenize(jdText).join(' ');
  tfidf.addDocument(r);
  tfidf.addDocument(j);
  const terms = new Set([...r.split(' '), ...j.split(' ')]);
  let dot = 0;
  let magR = 0;
  let magJ = 0;
  for (const t of terms) {
    if (!t) continue;
    const vR = tfidf.tfidf(t, 0);
    const vJ = tfidf.tfidf(t, 1);
    dot += vR * vJ;
    magR += vR * vR;
    magJ += vJ * vJ;
  }
  const sim = magR && magJ ? dot / (Math.sqrt(magR) * Math.sqrt(magJ)) : 0;
  return Math.min(Math.round(sim * 100 * 1.4), 100);
}

app.get('/api/health', async (_, res) => {
  try {
    await db.query('SELECT 1');
    res.json({ ok: true, db: 'connected' });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.post('/api/analyze', upload.single('resume'), async (req, res) => {
  try {
    const jd = req.body.job_description || '';
    if (!req.file || !jd.trim()) {
      return res.status(400).json({ error: 'PDF and JD required' });
    }

    const { text } = await pdfParse(req.file.buffer);
    const score = scoreMatch(text || '', jd);
    const jdSet = new Set(tokenize(jd));
    const resSet = new Set(tokenize(text || ''));
    const matched = [...jdSet].filter((w) => resSet.has(w)).sort();
    const missing = [...jdSet].filter((w) => !resSet.has(w)).sort();

    await db.query(
      'INSERT INTO analyses (filename, score, matched_keywords, missing_keywords) VALUES (?, ?, ?, ?)',
      [req.file.originalname, score, matched.join(','), missing.join(',')]
    );

    res.json({
      filename: req.file.originalname,
      score,
      matched_keywords: matched,
      missing_keywords: missing
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/history', async (_, res) => {
  try {
    const [rows] = await db.query(
      'SELECT id, filename, score, created_at FROM analyses ORDER BY created_at DESC LIMIT 10'
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`http://localhost:${PORT}`));