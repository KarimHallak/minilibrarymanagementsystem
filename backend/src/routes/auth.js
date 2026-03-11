import { Router } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import pool from '../db/pool.js';
import config from '../config.js';
import { authMiddleware } from '../middleware/auth.js';

const router = Router();

router.post('/signup', async (req, res) => {
  try {
    const { email, password, name, profile_picture_url: profilePictureUrl } = req.body;
    const trimmedEmail = (email || '').toString().trim().toLowerCase();
    if (!trimmedEmail || !password || !name) {
      return res.status(400).json({ error: 'Email, password, and name are required' });
    }
    const pictureUrl = (profilePictureUrl ?? req.body.profilePictureUrl ?? '').toString().trim() || null;
    const hash = await bcrypt.hash(password, 10);
    const result = await pool.query(
      `INSERT INTO library_users (email, password_hash, name, profile_picture_url)
       VALUES ($1, $2, $3, $4)
       RETURNING id, email, name, is_admin, profile_picture_url`,
      [trimmedEmail, hash, (name || '').toString().trim(), pictureUrl]
    );
    const user = result.rows[0];
    const token = jwt.sign(
      { userId: user.id, email: user.email, name: user.name, isAdmin: !!user.is_admin, profilePictureUrl: user.profile_picture_url },
      config.jwtSecret,
      { expiresIn: '7d' }
    );
    res.status(201).json({
      user: { id: user.id, email: user.email, name: user.name, isAdmin: !!user.is_admin, profilePictureUrl: user.profile_picture_url },
      token,
    });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(400).json({ error: 'Email already registered' });
    }
    console.error(err);
    res.status(500).json({ error: 'Signup failed' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const trimmedEmail = (email || '').toString().trim().toLowerCase();
    if (!trimmedEmail || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    const result = await pool.query(
      'SELECT id, email, name, password_hash, is_admin, profile_picture_url FROM library_users WHERE email = $1',
      [trimmedEmail]
    );
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    const token = jwt.sign(
      { userId: user.id, email: user.email, name: user.name, isAdmin: !!user.is_admin, profilePictureUrl: user.profile_picture_url },
      config.jwtSecret,
      { expiresIn: '7d' }
    );
    res.json({
      user: { id: user.id, email: user.email, name: user.name, isAdmin: !!user.is_admin, profilePictureUrl: user.profile_picture_url },
      token,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Login failed' });
  }
});

router.get('/me', authMiddleware, (req, res) => {
  res.json(req.user);
});

/**
 * GET /api/auth/me/summary
 * Returns the current user's reading summary (if any). Auth required.
 */
router.get('/me/summary', authMiddleware, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT reading_summary FROM library_users WHERE id = $1',
      [req.user.id]
    );
    const summary = result.rows[0]?.reading_summary ?? null;
    res.json({ summary });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch summary' });
  }
});

/**
 * PATCH /api/auth/profile
 * Body: { name?: string, profile_picture_url?: string }
 * Updates the current user's name and/or profile picture URL. Returns updated user and new token.
 */
router.patch('/profile', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const { name, profile_picture_url: profilePictureUrl } = req.body;
    const updates = [];
    const values = [];
    let i = 1;
    if (name !== undefined) {
      const trimmed = (name || '').toString().trim();
      if (!trimmed) return res.status(400).json({ error: 'Name cannot be empty' });
      updates.push(`name = $${i++}`);
      values.push(trimmed);
    }
    if (profilePictureUrl !== undefined) {
      const url = (profilePictureUrl ?? req.body.profilePictureUrl ?? '').toString().trim() || null;
      updates.push(`profile_picture_url = $${i++}`);
      values.push(url);
    }
    if (updates.length === 0) {
      return res.status(400).json({ error: 'Provide name and/or profile_picture_url to update' });
    }
    values.push(userId);
    const result = await pool.query(
      `UPDATE library_users SET ${updates.join(', ')} WHERE id = $${i} RETURNING id, email, name, is_admin, profile_picture_url`,
      values
    );
    const user = result.rows[0];
    const token = jwt.sign(
      { userId: user.id, email: user.email, name: user.name, isAdmin: !!user.is_admin, profilePictureUrl: user.profile_picture_url },
      config.jwtSecret,
      { expiresIn: '7d' }
    );
    res.json({
      user: { id: user.id, email: user.email, name: user.name, isAdmin: !!user.is_admin, profilePictureUrl: user.profile_picture_url },
      token,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

export default router;
