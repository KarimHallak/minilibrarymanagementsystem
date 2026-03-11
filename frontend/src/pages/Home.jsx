import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { books as booksApi, borrowals as borrowalsApi, ai as aiApi } from '../api';

const emptyBook = {
  title: '',
  author: '',
  isbn: '',
  genre: '',
  year_published: '',
  description: '',
  cover_url: '',
  total_copies: 1,
};

export default function Home() {
  const { user } = useAuth();
  const [books, setBooks] = useState([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(emptyBook);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [borrowingId, setBorrowingId] = useState(null);
  const [importResult, setImportResult] = useState(null);
  const [importing, setImporting] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [summarizeBook, setSummarizeBook] = useState(null);
  const [summarizeLines, setSummarizeLines] = useState(5);
  const [summarizeText, setSummarizeText] = useState(null);
  const [summarizeLoading, setSummarizeLoading] = useState(false);
  const [summarizeError, setSummarizeError] = useState(null);

  const isAdmin = user?.isAdmin === true;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const startItem = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const endItem = Math.min(page * pageSize, total);

  const loadBooks = (opts = {}) => {
    const p = opts.page ?? page;
    const ps = opts.pageSize ?? pageSize;
    const offset = (p - 1) * ps;
    booksApi.list(search || undefined, ps, offset).then((data) => {
      setBooks(data.books || []);
      setTotal(Number(data.total) || 0);
    }).catch((err) => setError(err.message)).finally(() => setLoading(false));
  };

  useEffect(() => {
    setLoading(true);
    setError(null);
    const doLoad = () => {
      const offset = (page - 1) * pageSize;
      booksApi.list(search || undefined, pageSize, offset).then((data) => {
        setBooks(data.books || []);
        setTotal(Number(data.total) || 0);
      }).catch((err) => setError(err.message)).finally(() => setLoading(false));
    };
    if (!search.trim()) {
      doLoad();
      return;
    }
    const timer = setTimeout(doLoad, 300);
    return () => clearTimeout(timer);
  }, [search, page, pageSize]);

  const goToPage = (p) => setPage(Math.max(1, Math.min(p, totalPages)));
  const handlePageSizeChange = (e) => {
    const val = Math.max(1, Math.min(100, parseInt(e.target.value, 10) || 20));
    setPageSize(val);
    setPage(1);
  };

  const openCreate = () => {
    setForm(emptyBook);
    setFormError('');
    setModal('create');
  };
  const openEdit = (book) => {
    setForm({
      title: book.title,
      author: book.author,
      isbn: book.isbn || '',
      genre: book.genre || '',
      year_published: book.year_published || '',
      description: book.description || '',
      cover_url: book.cover_url || '',
      total_copies: book.total_copies ?? 1,
    });
    setFormError('');
    setModal(book.id);
  };
  const closeModal = () => {
    setModal(null);
    setFormError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const payload = {
        ...form,
        year_published: form.year_published ? parseInt(form.year_published, 10) : null,
        total_copies: parseInt(form.total_copies, 10) || 1,
      };
      delete payload.available_copies;
      if (modal === 'create') await booksApi.create(payload);
      else await booksApi.update(modal, payload);
      closeModal();
      loadBooks();
    } catch (err) {
      setFormError(err.data?.error || err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this book?')) return;
    setSaving(true);
    try {
      await booksApi.delete(id);
      closeModal();
      loadBooks();
    } catch (err) {
      setFormError(err.data?.error || err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleBorrow = async (bookId) => {
    setBorrowingId(bookId);
    setError(null);
    try {
      await borrowalsApi.checkout(bookId);
      loadBooks();
    } catch (err) {
      setError(err.data?.error || err.message);
    } finally {
      setBorrowingId(null);
    }
  };

  const handleImportFile = async (file) => {
    if (!file || !file.name.toLowerCase().endsWith('.csv')) {
      setImportResult({ error: 'Please choose a .csv file.' });
      return;
    }
    setImporting(true);
    setImportResult(null);
    setError(null);
    try {
      const data = await booksApi.import(file);
      setImportResult(data);
      loadBooks();
    } catch (err) {
      setImportResult({ error: err.data?.error || err.message });
    } finally {
      setImporting(false);
    }
  };
  const onDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) handleImportFile(file);
  };
  const onDragOver = (e) => { e.preventDefault(); setDragOver(true); };
  const onDragLeave = () => setDragOver(false);

  const openSummarize = (book) => {
    setSummarizeBook(book);
    setSummarizeLines(5);
    setSummarizeText(null);
    setSummarizeError(null);
  };
  const closeSummarize = () => setSummarizeBook(null);
  const handleGenerateSummary = async () => {
    if (!summarizeBook) return;
    setSummarizeLoading(true);
    setSummarizeError(null);
    setSummarizeText(null);
    try {
      const data = await aiApi.summarize(summarizeBook.id, summarizeLines);
      setSummarizeText(data.summary || '');
    } catch (err) {
      setSummarizeError(err.data?.error || err.message);
    } finally {
      setSummarizeLoading(false);
    }
  };

  return (
    <div>
      <div className="home-toolbar">
        <h1 className="home-title">Library</h1>
        {user ? (
          <span className="home-greeting">Hello, <strong>{user.name}</strong> {isAdmin && <span className="admin-badge">Admin</span>}</span>
        ) : (
          <span className="home-greeting"><Link to="/login">Log in</Link> or <Link to="/signup">Sign up</Link></span>
        )}
        {isAdmin && <button type="button" onClick={openCreate} className="btn-add">Add book</button>}
      </div>

      {isAdmin && (
        <div className={`csv-import-zone ${dragOver ? 'csv-import-zone-active' : ''} ${importing ? 'csv-import-zone-disabled' : ''}`} onDrop={onDrop} onDragOver={onDragOver} onDragLeave={onDragLeave}>
          <input type="file" accept=".csv" id="csv-import-input" className="visually-hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleImportFile(f); e.target.value = ''; }} />
          <label htmlFor="csv-import-input" className={`csv-import-label ${importing ? 'csv-import-label-disabled' : ''}`}>{importing ? 'Importing…' : 'Drop CSV here or click to choose'}</label>
        </div>
      )}
      {importResult && (
        <div className="csv-import-result">
          {importResult.error ? <p className="error">{importResult.error}</p> : (
            <>
              <p className="csv-import-success">Imported {importResult.imported} of {importResult.totalRows} rows.</p>
              {importResult.errors?.length > 0 && (
                <ul className="csv-import-errors">
                  {importResult.errors.slice(0, 10).map((e, i) => <li key={i}>Row {e.row}: {e.message}</li>)}
                  {importResult.errors.length > 10 && <li>… and {importResult.errors.length - 10} more</li>}
                </ul>
              )}
            </>
          )}
        </div>
      )}

      <div className="book-list-toolbar">
        <input type="search" className="book-list-toolbar-search" placeholder="Search by title, author, genre, ISBN, year, or description" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} aria-label="Search books" />
        <label className="book-list-toolbar-label">
          Items per page:
          <select value={pageSize} onChange={handlePageSizeChange} className="book-list-toolbar-select">
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
        </label>
      </div>

      {error && <p className="error">{error}</p>}
      {loading ? (
        <p className="loading">Loading books…</p>
      ) : books.length === 0 ? (
        <p className="text-muted">No books found. {isAdmin ? 'Click Add book to create one.' : 'Try a different search.'}</p>
      ) : (
        <>
          <p className="results-info">Showing {startItem}–{endItem} of {total} books</p>
          <ul className="book-grid">
            {books.map((book) => (
              <li key={book.id} className="book-card">
                {book.cover_url ? <img src={book.cover_url} alt="" className="book-cover" /> : <div className="book-cover-placeholder">📖</div>}
                <div className="book-card-body">
                  <h3 className="book-title">{book.title}</h3>
                  <p className="book-author">{book.author}</p>
                  {book.genre && <span className="book-genre">{book.genre}</span>}
                  <p className="book-availability">{Number(book.available_copies)} of {Number(book.total_copies)} available</p>
                  {user && Number(book.available_copies) > 0 && (
                    <button type="button" className="btn-borrow" onClick={() => handleBorrow(book.id)} disabled={borrowingId === book.id}>
                      {borrowingId === book.id ? 'Borrowing…' : 'Borrow'}
                    </button>
                  )}
                  {user && (
                    <button type="button" className="btn-summarize" onClick={() => openSummarize(book)}>
                      Summarize this book
                    </button>
                  )}
                  {isAdmin && (
                    <div className="book-card-actions">
                      <button type="button" className="btn-edit" onClick={() => openEdit(book)}>Edit</button>
                      <button type="button" className="btn-delete" onClick={() => handleDelete(book.id)} disabled={saving}>Delete</button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {totalPages > 1 && (
            <nav className="pagination">
              <button type="button" onClick={() => goToPage(page - 1)} disabled={page <= 1}>Previous</button>
              <span className="pagination-info">Page {page} of {totalPages}</span>
              {page > 1 && <button type="button" onClick={() => goToPage(1)}>1</button>}
              {page > 2 && <span className="pagination-ellipsis">…</span>}
              {page > 1 && page < totalPages && <button type="button" disabled className="pagination-current">{page}</button>}
              {page < totalPages - 1 && <span className="pagination-ellipsis">…</span>}
              {totalPages > 1 && page < totalPages && <button type="button" onClick={() => goToPage(totalPages)}>{totalPages}</button>}
              <button type="button" onClick={() => goToPage(page + 1)} disabled={page >= totalPages}>Next</button>
            </nav>
          )}
        </>
      )}

      {summarizeBook && (
        <div className="modal-overlay" onClick={closeSummarize}>
          <div className="modal summarize-modal" onClick={(e) => e.stopPropagation()}>
            <h2>Summarize: {summarizeBook.title}</h2>
            <p className="modal-subtitle">by {summarizeBook.author}</p>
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

      {modal && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>{modal === 'create' ? 'Add book' : 'Edit book'}</h2>
            <form onSubmit={handleSubmit}>
              <label>Title <input value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} required /></label>
              <label>Author <input value={form.author} onChange={(e) => setForm((f) => ({ ...f, author: e.target.value }))} required /></label>
              <label>ISBN <input value={form.isbn} onChange={(e) => setForm((f) => ({ ...f, isbn: e.target.value }))} /></label>
              <label>Genre <input value={form.genre} onChange={(e) => setForm((f) => ({ ...f, genre: e.target.value }))} /></label>
              <label>Year <input type="number" value={form.year_published} onChange={(e) => setForm((f) => ({ ...f, year_published: e.target.value }))} /></label>
              <label>Description <textarea value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} /></label>
              <label>Cover URL <input value={form.cover_url} onChange={(e) => setForm((f) => ({ ...f, cover_url: e.target.value }))} /></label>
              <label>Total copies <input type="number" min="1" value={form.total_copies} onChange={(e) => setForm((f) => ({ ...f, total_copies: e.target.value }))} /></label>
              {formError && <p className="error">{formError}</p>}
              <div className="form-actions">
                <button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
                <button type="button" onClick={closeModal}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
