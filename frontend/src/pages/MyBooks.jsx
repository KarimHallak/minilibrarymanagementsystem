import React, { useState, useEffect } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { borrowals as borrowalsApi } from '../api';

export default function MyBooks() {
  const { user } = useAuth();
  const [borrowals, setBorrowals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [returningId, setReturningId] = useState(null);

  useEffect(() => {
    if (!user) return;
    borrowalsApi
      .my()
      .then(setBorrowals)
      .catch(() => setBorrowals([]))
      .finally(() => setLoading(false));
  }, [user]);

  const handleReturn = async (borrowalId) => {
    setReturningId(borrowalId);
    try {
      await borrowalsApi.checkin(borrowalId);
      setBorrowals((prev) => prev.filter((b) => b.id !== borrowalId));
    } finally {
      setReturningId(null);
    }
  };

  if (!user) return <Navigate to="/login" replace />;

  const active = borrowals.filter((b) => !b.returned_at);
  const returned = borrowals.filter((b) => b.returned_at);

  return (
    <div>
      <h1>My books</h1>
      {loading ? (
        <p className="loading">Loading…</p>
      ) : (
        <>
          {active.length > 0 && (
            <section>
              <h2>Currently borrowed</h2>
              <ul className="my-books-list">
                {active.map((b) => (
                  <li key={b.id} className="my-book-item">
                    <span><strong>{b.book_title}</strong> by {b.book_author}</span>
                    <button type="button" className="btn-return" onClick={() => handleReturn(b.id)} disabled={returningId === b.id}>
                      {returningId === b.id ? 'Returning…' : 'Return'}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {returned.length > 0 && (
            <section className="my-books-returned-section">
              <h2>Returned</h2>
              <ul className="my-books-list">
                {returned.map((b) => (
                  <li key={b.id} className="my-book-item my-book-item-returned">
                    <span><strong>{b.book_title}</strong> by {b.book_author}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {borrowals.length === 0 && (
            <p>You haven't borrowed any books yet. <Link to="/">Browse the catalog</Link>.</p>
          )}
        </>
      )}
    </div>
  );
}
