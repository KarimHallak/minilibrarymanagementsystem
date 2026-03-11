import 'dotenv/config';
import express from 'express';
import fs from 'fs/promises';
import path from 'path';
import cors from 'cors';
import config from './config.js';
import booksRoutes from './routes/books.js';
import authRoutes from './routes/auth.js';
import borrowalsRoutes from './routes/borrowals.js';
import aiRoutes from './routes/ai.js';

const app = express();
const AVATARS_DIR = path.join(process.cwd(), 'generated_avatars');

app.use(cors({ origin: config.frontendUrl, credentials: true }));
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/books', booksRoutes);
app.use('/api/borrowals', borrowalsRoutes);
app.use('/api/ai', aiRoutes);

app.get('/api/avatar/:userId', async (req, res) => {
  const userId = parseInt(req.params.userId, 10);
  if (Number.isNaN(userId) || userId < 1) return res.status(400).send();
  const filePath = path.join(AVATARS_DIR, `${userId}.png`);
  try {
    await fs.access(filePath);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.sendFile(filePath, (err) => { if (err) res.status(404).end(); });
  } catch {
    res.status(404).end();
  }
});

app.get('/api/health', (req, res) => res.json({ ok: true }));

app.listen(config.port, () => {
  console.log(`Server running on http://localhost:${config.port}`);
});
