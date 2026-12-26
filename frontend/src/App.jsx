import { useEffect, useState } from 'react';

const API = 'http://localhost:5000';

export default function App() {
  const [file, setFile] = useState(null);
  const [jd, setJd] = useState('');
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function loadHistory() {
    try {
      const res = await fetch(`${API}/api/history`);
      if (!res.ok) return;
      const data = await res.json();
      setHistory(data);
    } catch {
      // Ignore transient load error until backend responds
    }
  }

  useEffect(() => {
    loadHistory();
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!file || !jd.trim()) {
      setError('PDF resume and job description both are required.');
      return;
    }

    const formData = new FormData();
    formData.append('resume', file);
    formData.append('job_description', jd);

    setLoading(true);
    try {
      const res = await fetch(`${API}/api/analyze`, {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Analysis failed.');
      } else {
        setResult(data);
        await loadHistory();
      }
    } catch {
      setError('Could not reach backend on http://localhost:5000.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ maxWidth: 820, margin: '32px auto', fontFamily: 'system-ui, sans-serif', padding: '0 16px' }}>
      <h1>Resume Analyzer</h1>

      <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 12, marginBottom: 24 }}>
        <input
          type="file"
          accept="application/pdf"
          onChange={(e) => setFile(e.target.files?.[0] || null)}
        />
        <textarea
          rows={6}
          placeholder="Paste job description here..."
          value={jd}
          onChange={(e) => setJd(e.target.value)}
        />
        <button type="submit" disabled={loading}>
          {loading ? 'Analyzing...' : 'Analyze Resume'}
        </button>
      </form>

      {error && <p style={{ color: 'crimson' }}>{error}</p>}

      {result && (
        <section style={{ border: '1px solid #ccc', padding: 16, borderRadius: 8, marginBottom: 24 }}>
          <h2>Match Score: {result.score}%</h2>
          <p><strong>File:</strong> {result.filename}</p>
          <p><strong>Matched Keywords:</strong> {result.matched_keywords.join(', ') || 'None'}</p>
          <p><strong>Missing Keywords:</strong> {result.missing_keywords.join(', ') || 'None'}</p>
        </section>
      )}

      <section>
        <h2>Recent Analyses</h2>
        {history.length === 0 ? (
          <p>No analyses saved yet.</p>
        ) : (
          <ul>
            {history.map((item) => (
              <li key={item.id}>
                {item.filename} — <strong>{item.score}%</strong>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}