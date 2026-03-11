import { Router } from 'express';
import pool from '../db/pool.js';
import { authMiddleware } from '../middleware/auth.js';

const router = Router();
router.use(authMiddleware);

router.post('/checkout', async (req, res) => {
  try {
    const bookId = req.body.book_id != null ? Number(req.body.book_id) : null;
    const userId = req.user.id;
    if (bookId == null || Number.isNaN(bookId)) {
      return res.status(400).json({ error: 'book_id is required' });
    }
    const bookResult = await pool.query('SELECT id, available_copies FROM books WHERE id = $1', [bookId]);
    if (bookResult.rows.length === 0) return res.status(404).json({ error: 'Book not found' });
    const avail = Number(bookResult.rows[0].available_copies);
    if (avail < 1) return res.status(400).json({ error: 'No copies available' });

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('INSERT INTO borrowals (book_id, user_id) VALUES ($1, $2)', [bookId, userId]);
      await client.query('UPDATE books SET available_copies = available_copies - 1, updated_at = NOW() WHERE id = $1', [bookId]);
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }

    const row = await pool.query(
      `SELECT b.id, b.book_id, b.user_id, b.borrowed_at, b.returned_at, k.title AS book_title, k.author AS book_author
       FROM borrowals b JOIN books k ON k.id = b.book_id WHERE b.book_id = $1 AND b.user_id = $2 ORDER BY b.borrowed_at DESC LIMIT 1`,
      [bookId, userId]
    );
    res.status(201).json(row.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Checkout failed' });
  }
});

router.post('/checkin', async (req, res) => {
  try {
    const borrowalId = req.body.borrowal_id != null ? Number(req.body.borrowal_id) : null;
    const userId = req.user.id;
    if (borrowalId == null || Number.isNaN(borrowalId)) {
      return res.status(400).json({ error: 'borrowal_id is required' });
    }
    const b = await pool.query('SELECT id, book_id FROM borrowals WHERE id = $1 AND user_id = $2 AND returned_at IS NULL', [borrowalId, userId]);
    if (b.rows.length === 0) return res.status(404).json({ error: 'Borrowal not found or already returned' });

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('UPDATE borrowals SET returned_at = NOW() WHERE id = $1', [borrowalId]);
      await client.query('UPDATE books SET available_copies = available_copies + 1, updated_at = NOW() WHERE id = $1', [b.rows[0].book_id]);
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Check-in failed' });
  }
});

router.get('/my', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT b.id, b.book_id, b.borrowed_at, b.returned_at, k.title AS book_title, k.author AS book_author
       FROM borrowals b JOIN books k ON k.id = b.book_id WHERE b.user_id = $1 ORDER BY b.borrowed_at DESC`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch borrowals' });
  }
});

export default router;
