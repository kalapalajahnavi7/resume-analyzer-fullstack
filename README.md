# Resume Analyzer (Full-Stack)

Full-stack resume-to-JD analyzer built with React (Vite), Node.js/Express, and MySQL 8.0.

## Tech Stack
- **Frontend:** React, Vite
- **Backend:** Node.js, Express, Multer, pdf-parse, Natural (TF-IDF + cosine similarity)
- **Database:** MySQL 8.0 (`resume_analyzer` -> `analyses` table)

## API Endpoints
- `GET /api/health` — MySQL connection check
- `POST /api/analyze` — PDF upload, TF-IDF scoring, and DB insert
- `GET /api/history` — Recent analysis records
