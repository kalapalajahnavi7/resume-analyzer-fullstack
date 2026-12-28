import { useEffect, useState } from "react";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem("token") || "");
  const [user, setUser] = useState(null);
  const [authMode, setAuthMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  const [file, setFile] = useState(null);
  const [jobDescription, setJobDescription] = useState("");
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [analyzeError, setAnalyzeError] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [copied, setCopied] = useState(false);

  async function loadProfileAndHistory(activeToken) {
    try {
      const [meRes, histRes] = await Promise.all([
        fetch(`${API_URL}/api/auth/me`, {
          headers: { Authorization: `Bearer ${activeToken}` },
        }),
        fetch(`${API_URL}/api/history`, {
          headers: { Authorization: `Bearer ${activeToken}` },
        }),
      ]);

      if (!meRes.ok) {
        handleLogout();
        return;
      }

      const meData = await meRes.json();
      setUser(meData.user);

      if (histRes.ok) {
        const histData = await histRes.json();
        setHistory(histData.history || []);
      }
    } catch {
      setAuthError("Server unreachable. Check backend on port 5000.");
    }
  }

  useEffect(() => {
    if (token) {
      loadProfileAndHistory(token);
    }
  }, [token]);

  function handleLogout() {
    localStorage.removeItem("token");
    setToken("");
    setUser(null);
    setHistory([]);
    setResult(null);
    setCopied(false);
  }

  async function handleAuthSubmit(e) {
    e.preventDefault();
    setAuthError("");
    setAuthLoading(true);
    try {
      const endpoint = authMode === "signup" ? "/api/auth/signup" : "/api/auth/login";
      const res = await fetch(`${API_URL}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || "Authentication failed");
        return;
      }
      localStorage.setItem("token", data.token);
      setToken(data.token);
      setUser(data.user);
      setPassword("");
    } catch {
      setAuthError("Network error while connecting to backend");
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleAnalyze(e) {
    e.preventDefault();
    setAnalyzeError("");
    setCopied(false);

    if (!file) {
      setAnalyzeError("Please select a PDF resume.");
      return;
    }
    if (!jobDescription.trim()) {
      setAnalyzeError("Please paste a job description.");
      return;
    }

    setAnalyzing(true);
    try {
      const formData = new FormData();
      formData.append("resume", file);
      formData.append("jobDescription", jobDescription);

      const res = await fetch(`${API_URL}/api/analyze`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setAnalyzeError(data.error || "Analysis failed");
        return;
      }

      setResult(data);
      setUser((prev) =>
        prev ? { ...prev, credits: data.remainingCredits } : prev
      );
      await loadProfileAndHistory(token);
    } catch {
      setAnalyzeError("Upload failed. Check backend logs.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleCopyReport() {
    if (!result) return;
    const matched = result.matchedKeywords?.join(", ") || "None";
    const missing = result.missingKeywords?.join(", ") || "None";
    const report = [
      `Resume Analyzer Report`,
      `File: ${result.filename}`,
      `Score: ${result.score}%`,
      `Matched: ${matched}`,
      `Missing: ${missing}`,
    ].join("\n");

    try {
      await navigator.clipboard.writeText(report);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setAnalyzeError("Could not copy to clipboard.");
    }
  }

  if (!token) {
    return (
      <div style={{ maxWidth: 420, margin: "60px auto", fontFamily: "sans-serif" }}>
        <h2>Resume Analyzer V2</h2>
        <p>
          {authMode === "login"
            ? "Login to access your credits and analyses."
            : "Create an account and get 3 free credits."}
        </p>

        <form onSubmit={handleAuthSubmit} style={{ display: "grid", gap: 12 }}>
          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <input
            type="password"
            placeholder="Password (min 6 chars)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          {authError && <p style={{ color: "crimson", margin: 0 }}>{authError}</p>}
          <button type="submit" disabled={authLoading}>
            {authLoading
              ? "Please wait..."
              : authMode === "login"
              ? "Login"
              : "Sign Up (3 Free Credits)"}
          </button>
        </form>

        <button
          type="button"
          onClick={() => {
            setAuthMode(authMode === "login" ? "signup" : "login");
            setAuthError("");
          }}
          style={{ marginTop: 12 }}
        >
          {authMode === "login"
            ? "Need an account? Sign up"
            : "Already have an account? Login"}
        </button>
      </div>
    );
  }

  const chipStyle = (bg, border) => ({
    display: "inline-block",
    padding: "4px 10px",
    borderRadius: 999,
    fontSize: 12,
    background: bg,
    border: `1px solid ${border}`,
  });

  return (
    <div style={{ maxWidth: 820, margin: "32px auto", fontFamily: "sans-serif" }}>
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 24,
        }}
      >
        <div>
          <h2 style={{ margin: 0 }}>Resume Analyzer</h2>
          <small>{user?.email}</small>
        </div>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <strong>Credits: {user?.credits ?? 0}</strong>
          <button type="button" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </header>

      <form onSubmit={handleAnalyze} style={{ display: "grid", gap: 12 }}>
        <input
          type="file"
          accept="application/pdf"
          onChange={(e) => setFile(e.target.files?.[0] || null)}
        />
        <textarea
          rows={6}
          placeholder="Paste target Job Description here..."
          value={jobDescription}
          onChange={(e) => setJobDescription(e.target.value)}
        />
        {analyzeError && <p style={{ color: "crimson", margin: 0 }}>{analyzeError}</p>}
        <button type="submit" disabled={analyzing || (user?.credits ?? 0) <= 0}>
          {analyzing
            ? "Analyzing..."
            : (user?.credits ?? 0) <= 0
            ? "No Credits Left"
            : "Analyze Resume (1 Credit)"}
        </button>
      </form>

      {result && (
        <section style={{ marginTop: 24, padding: 16, border: "1px solid #ccc" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3 style={{ margin: 0 }}>Score: {result.score}%</h3>
            <button type="button" onClick={handleCopyReport}>
              {copied ? "Copied!" : "Copy Report"}
            </button>
          </div>
          <p>File: {result.filename}</p>

          <div style={{ marginTop: 10 }}>
            <strong>Matched:</strong>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
              {(result.matchedKeywords || []).length === 0 ? (
                <span>None</span>
              ) : (
                result.matchedKeywords.slice(0, 12).map((kw) => (
                  <span key={kw} style={chipStyle("#e8f5e9", "#66bb6a")}>
                    {kw}
                  </span>
                ))
              )}
            </div>
          </div>

          <div style={{ marginTop: 12 }}>
            <strong>Missing:</strong>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
              {(result.missingKeywords || []).length === 0 ? (
                <span>None</span>
              ) : (
                result.missingKeywords.slice(0, 12).map((kw) => (
                  <span key={kw} style={chipStyle("#ffebee", "#ef5350")}>
                    {kw}
                  </span>
                ))
              )}
            </div>
          </div>
        </section>
      )}

      <section style={{ marginTop: 32 }}>
        <h3>Your History</h3>
        {history.length === 0 ? (
          <p>No analyses yet.</p>
        ) : (
          <ul>
            {history.map((item) => (
              <li key={item.id}>
                #{item.id} — {item.filename} — <strong>{item.score}%</strong>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}