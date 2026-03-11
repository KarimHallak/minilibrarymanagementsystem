import { Router } from 'express';
import { parse } from 'csv-parse/sync';
import multer from 'multer';
import pool from '../db/pool.js';
import { authMiddleware, requireAdmin } from '../middleware/auth.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 } });

router.get('/', async (req, res) => {
  try {
    const q = (req.query.q || '').trim();
    const limit = Math.min(parseInt(req.query.limit || '20', 10), 100);
    const offset = Math.max(0, parseInt(req.query.offset || '0', 10));

    let result;
    if (q) {
      const pattern = `%${q}%`;
      result = await pool.query(
        `SELECT id, title, author, isbn, genre, year_published, description, cover_url, total_copies, available_copies, created_at,
                COUNT(*) OVER() AS _total
         FROM books
         WHERE title ILIKE $1 OR author ILIKE $1 OR genre ILIKE $1 OR isbn ILIKE $1 OR description ILIKE $1 OR CAST(year_published AS TEXT) LIKE $1
         ORDER BY title LIMIT $2 OFFSET $3`,
        [pattern, limit, offset]
      );
    } else {
      result = await pool.query(
        `SELECT id, title, author, isbn, genre, year_published, description, cover_url, total_copies, available_copies, created_at,
                COUNT(*) OVER() AS _total
         FROM books ORDER BY title LIMIT $1 OFFSET $2`,
        [limit, offset]
      );
    }
    const total = result.rows.length > 0 ? Number(result.rows[0]._total) : 0;
    const books = result.rows.map(({ _total, ...book }) => book);
    res.json({ books, total });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch books' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('SELECT * FROM books WHERE id = $1', [id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Book not found' });
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch book' });
  }
});

router.post('/', authMiddleware, requireAdmin, async (req, res) => {
  try {
    const { title, author, isbn, genre, year_published, description, cover_url, total_copies = 1 } = req.body;
    if (!title || !author) return res.status(400).json({ error: 'Title and author are required' });
    const total = Math.max(1, parseInt(total_copies, 10) || 1);
    const result = await pool.query(
      `INSERT INTO books (title, author, isbn, genre, year_published, description, cover_url, total_copies, available_copies)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [title, author, isbn || null, genre || null, year_published ? parseInt(year_published, 10) : null, description || null, cover_url || null, total, total]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create book' });
  }
});

router.post('/import', authMiddleware, requireAdmin, upload.single('file'), async (req, res) => {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ error: 'No file uploaded. Use field name "file" and a .csv file.' });
    }
    const raw = req.file.buffer.toString('utf-8');
    let rows;
    try {
      rows = parse(raw, { columns: true, skip_empty_lines: true, trim: true, relax_column_count: true });
    } catch (parseErr) {
      return res.status(400).json({ error: 'Invalid CSV: ' + (parseErr.message || 'parse failed') });
    }
    const errors = [];
    let imported = 0;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const title = (row.title ?? row.Title ?? '').toString().trim();
      const author = (row.author ?? row.Author ?? '').toString().trim();
      if (!title || !author) {
        errors.push({ row: i + 2, message: 'Title and author are required' });
        continue;
      }
      const total = Math.max(1, parseInt(row.total_copies ?? '1', 10) || 1);
      try {
        await pool.query(
          `INSERT INTO books (title, author, isbn, genre, year_published, description, cover_url, total_copies, available_copies)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [title, author, (row.isbn ?? row.ISBN ?? '') || null, (row.genre ?? '').toString().trim() || null, row.year_published ? parseInt(row.year_published, 10) : null, (row.description ?? '').toString().trim() || null, (row.cover_url ?? '').toString().trim() || null, total, total]
        );
        imported++;
      } catch (insertErr) {
        errors.push({ row: i + 2, message: insertErr.message || 'Insert failed' });
      }
    }
    res.json({ imported, totalRows: rows.length, errors });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to import CSV' });
  }
});

router.put('/:id', authMiddleware, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { title, author, isbn, genre, year_published, description, cover_url, total_copies } = req.body;
    const existing = await pool.query('SELECT * FROM books WHERE id = $1', [id]);
    if (existing.rows.length === 0) return res.status(404).json({ error: 'Book not found' });
    const row = existing.rows[0];
    const newTotal = total_copies !== undefined ? Math.max(1, parseInt(total_copies, 10) || 1) : row.total_copies;
    const currentlyBorrowed = row.total_copies - row.available_copies;
    const newAvailable = Math.max(0, newTotal - currentlyBorrowed);
    const result = await pool.query(
      `UPDATE books SET title = COALESCE($2, title), author = COALESCE($3, author), isbn = COALESCE($4, isbn), genre = COALESCE($5, genre),
        year_published = COALESCE($6, year_published), description = COALESCE($7, description), cover_url = COALESCE($8, cover_url),
        total_copies = $9, available_copies = $10, updated_at = NOW() WHERE id = $1 RETURNING *`,
      [id, title ?? row.title, author ?? row.author, isbn !== undefined ? isbn : row.isbn, genre !== undefined ? genre : row.genre, year_published !== undefined ? (year_published ? parseInt(year_published, 10) : null) : row.year_published, description !== undefined ? description : row.description, cover_url !== undefined ? cover_url : row.cover_url, newTotal, newAvailable]
    );
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update book' });
  }
});

router.delete('/:id', authMiddleware, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('DELETE FROM books WHERE id = $1 RETURNING id', [id]);
    if (result.rowCount === 0) return res.status(404).json({ error: 'Book not found' });
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete book' });
  }
});

export default router;
