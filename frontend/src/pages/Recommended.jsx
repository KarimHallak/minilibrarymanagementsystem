import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { ai as aiApi, borrowals as borrowalsApi } from '../api';

export default function Recommended() {
  const { user } = useAuth();
  const [recommendations, setRecommendations] = useState([]);
  const [source, setSource] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [borrowingId, setBorrowingId] = useState(null);
  const [borrowError, setBorrowError] = useState(null);
  const [summarizeRec, setSummarizeRec] = useState(null);
  const [summarizeLines, setSummarizeLines] = useState(5);
  const [summarizeText, setSummarizeText] = useState(null);
  const [summarizeLoading, setSummarizeLoading] = useState(false);
  const [summarizeError, setSummarizeError] = useState(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    aiApi
      .recommendations()
      .then((data) => {
        setRecommendations(data.recommendations || []);
        setSource(data.source || '');
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const handleBorrow = async (bookId) => {
    setBorrowError(null);
    setBorrowingId(bookId);
    try {
      await borrowalsApi.checkout(bookId);
    } catch (err) {
      setBorrowError(err.data?.error || err.message);
    } finally {
      setBorrowingId(null);
    }
  };

  const openSummarize = (rec) => {
    setSummarizeRec(rec);
    setSummarizeLines(5);
    setSummarizeText(null);
    setSummarizeError(null);
  };
  const closeSummarize = () => setSummarizeRec(null);
  const handleGenerateSummary = async () => {
    if (!summarizeRec) return;
    setSummarizeLoading(true);
    setSummarizeError(null);
    setSummarizeText(null);
    try {
      const data = await aiApi.summarize(summarizeRec.id, summarizeLines);
      setSummarizeText(data.summary || '');
    } catch (err) {
      setSummarizeError(err.data?.error || err.message);
    } finally {
      setSummarizeLoading(false);
    }
  };

  const subtitle =
    source === 'openai' && user ? 'Based on your reading history'
      : source === 'openai' ? 'Discover these picks'
      : source === 'random' || source === 'fallback' ? 'Picked from our collection'
      : 'Recommended for you';

  const sourceLabel = source === 'openai'
    ? 'Using AI (OpenAI)'
    : source === 'random' || source === 'fallback'
      ? 'Using random picks (no API key or quota exceeded)'
      : null;

  return (
    <div className="recommended-page">
      <h1>Recommended for you</h1>
      <p className="recommended-subtitle">{subtitle}</p>
      {sourceLabel && (
        <p className="recommended-source-badge" title={source === 'openai' ? 'Recommendations from OpenAI based on our catalog' : 'Random selection from catalog; set OPENAI_API_KEY in backend for AI recommendations'}>
          {sourceLabel}
        </p>
      )}

      {loading && <p className="loading">Loading recommendations…</p>}
      {error && <p className="error">{error}</p>}
      {borrowError && <p className="error">{borrowError}</p>}

      {!loading && !error && recommendations.length === 0 && (
        <p>No recommendations right now. Check back later or add more books to the catalog.</p>
      )}

      {!loading && !error && recommendations.length > 0 && (
        <ul className="recommended-list">
          {recommendations.map((rec) => (
            <li key={rec.id} className="recommended-card">
              <div className="recommended-card-content">
                <h3>{rec.title}</h3>
                <p className="recommended-author">{rec.author}</p>
                {rec.genre && <p className="recommended-genre">{rec.genre}</p>}
                <p className="recommended-reason">{rec.reason}</p>
                {user ? (
                  <>
                    <button type="button" className="btn-borrow" onClick={() => handleBorrow(rec.id)} disabled={borrowingId === rec.id}>
                      {borrowingId === rec.id ? 'Borrowing…' : 'Borrow'}
                    </button>
                    <button type="button" className="btn-summarize" onClick={() => openSummarize(rec)}>Summarize this book</button>
                  </>
                ) : (
                  <p className="recommended-login-hint">Log in to borrow this book.</p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {summarizeRec && (
        <div className="modal-overlay" onClick={closeSummarize}>
          <div className="modal summarize-modal" onClick={(e) => e.stopPropagation()}>
            <h2>Summarize: {summarizeRec.title}</h2>
            <p className="modal-subtitle">by {summarizeRec.author}</p>
            <label>
              Number of lines (1–20)
              <input type="number" min={1} max={20} value={summarizeLines} onChange={(e) => setSummarizeLines(Math.max(1, Math.min(20, parseInt(e.target.value, 10) || 1)))} />
            </label>
            <div className="form-actions">
              <button type="button" onClick={handleGenerateSummary} disabled={summarizeLoading}>
                {summarizeLoading ? 'Generating…' : 'Generate summary'}
              </button>
              <button type="button" onClick={closeSummarize}>Close</button>
            </div>
            {summarizeError && <p className="error">{summarizeError}</p>}
            {summarizeText && (
              <div className="summarize-result">
                <h3>Summary</h3>
                <p className="summarize-text">{summarizeText}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
