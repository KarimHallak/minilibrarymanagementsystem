import { Router } from 'express';
import fs from 'fs/promises';
import path from 'path';
import jwt from 'jsonwebtoken';
import OpenAI from 'openai';
import pool from '../db/pool.js';
import config from '../config.js';
import { authMiddleware } from '../middleware/auth.js';

const router = Router();
const AVATARS_DIR = path.join(process.cwd(), 'generated_avatars');
const openai = config.openaiApiKey ? new OpenAI({ apiKey: config.openaiApiKey }) : null;

function getOptionalUserId(req) {
  const token = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : null;
  if (!token) return null;
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    return payload.userId ?? null;
  } catch {
    return null;
  }
}

router.get('/recommendations', async (req, res) => {
  try {
    const userId = getOptionalUserId(req);
    const catalogResult = await pool.query(
      'SELECT id, title, author, genre, description FROM books ORDER BY title LIMIT 80'
    );
    const catalog = catalogResult.rows;
    if (catalog.length === 0) return res.json({ recommendations: [], source: 'none' });

    if (!openai) {
      const shuffled = [...catalog].sort(() => Math.random() - 0.5);
      const picks = shuffled.slice(0, 5).map((b) => ({
        id: b.id, title: b.title, author: b.author, genre: b.genre,
        reason: 'Picked from our collection for you.',
      }));
      return res.json({ recommendations: picks, source: 'random' });
    }

    let userContext = 'The user has no borrow history yet. Suggest 5 diverse, engaging books from the catalog.';
    if (userId) {
      const borrowResult = await pool.query(
        `SELECT b.title, b.author, b.genre FROM borrowals r JOIN books b ON b.id = r.book_id WHERE r.user_id = $1 AND r.returned_at IS NULL ORDER BY r.borrowed_at DESC LIMIT 10`,
        [userId]
      );
      const returnedResult = await pool.query(
        `SELECT b.title, b.author, b.genre FROM borrowals r JOIN books b ON b.id = r.book_id WHERE r.user_id = $1 AND r.returned_at IS NOT NULL ORDER BY r.returned_at DESC LIMIT 5`,
        [userId]
      );
      const recent = [...borrowResult.rows, ...returnedResult.rows];
      if (recent.length > 0) {
        const list = recent.map((r) => `"${r.title}" by ${r.author} (${r.genre || 'unknown'})`).join('; ');
        userContext = `The user has borrowed or recently returned: ${list}. Suggest 5 books from the catalog below that they might enjoy.`;
      }
    }

    const catalogText = catalog.map((b) => `- ${b.title} by ${b.author} (${b.genre || 'N/A'}) [id: ${b.id}]`).join('\n');

    function sendRandomFallback() {
      const shuffled = [...catalog].sort(() => Math.random() - 0.5);
      const picks = shuffled.slice(0, 5).map((b) => ({
        id: b.id, title: b.title, author: b.author, genre: b.genre,
        reason: 'Picked from our collection for you.',
      }));
      return res.json({ recommendations: picks, source: 'fallback' });
    }

    let completion;
    try {
      completion = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: 'You are a librarian. Reply only with valid JSON: [{"id": number, "reason": "string"}]' },
          { role: 'user', content: `${userContext}\n\nCatalog:\n${catalogText}\n\nReturn exactly 5 recommendations as JSON array with "id" and "reason".` },
        ],
        temperature: 0.7,
      });
    } catch (apiErr) {
      const status = apiErr.status ?? apiErr.statusCode;
      const code = apiErr.code ?? apiErr.error?.code;
      if (status === 429 || status === 503 || code === 'insufficient_quota' || code === 'rate_limit_exceeded') {
        console.warn('OpenAI quota/rate limit; using random recommendations:', code || status);
        return sendRandomFallback();
      }
      return sendRandomFallback();
    }

    const raw = completion.choices[0]?.message?.content?.trim() || '[]';
    let parsed = [];
    try {
      parsed = JSON.parse(raw.replace(/```json?\s*|\s*```/g, '').trim());
      if (!Array.isArray(parsed)) parsed = [];
    } catch {
      parsed = [];
    }
    const idSet = new Set(catalog.map((b) => b.id));
    const recommendations = parsed
      .filter((r) => r && typeof r.id === 'number' && idSet.has(r.id))
      .slice(0, 5)
      .map((r) => {
        const book = catalog.find((b) => b.id === r.id);
        return { id: book.id, title: book.title, author: book.author, genre: book.genre, reason: r.reason || 'Recommended for you.' };
      });
    if (recommendations.length === 0) return sendRandomFallback();
    res.json({ recommendations, source: 'openai' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to get recommendations' });
  }
});

/**
 * POST /api/ai/summarize
 * Body: { book_id: number, max_lines?: number } (max_lines 1–20, default 5)
 * Returns: { summary: string }
 * Requires auth. Uses OpenAI to summarize the book in up to max_lines sentences.
 */
router.post('/summarize', authMiddleware, async (req, res) => {
  try {
    const bookId = req.body.book_id != null ? Number(req.body.book_id) : null;
    let maxLines = req.body.max_lines != null ? parseInt(req.body.max_lines, 10) : 5;
    if (Number.isNaN(maxLines) || maxLines < 1) maxLines = 1;
    if (maxLines > 20) maxLines = 20;

    if (bookId == null || Number.isNaN(bookId)) {
      return res.status(400).json({ error: 'book_id is required' });
    }

    const bookResult = await pool.query(
      'SELECT id, title, author, genre, year_published, description FROM books WHERE id = $1',
      [bookId]
    );
    if (bookResult.rows.length === 0) {
      return res.status(404).json({ error: 'Book not found' });
    }
    const book = bookResult.rows[0];

    if (!openai) {
      return res.status(503).json({ error: 'Summarize feature requires OPENAI_API_KEY to be set on the server.' });
    }

    const bookInfo = `Title: ${book.title}\nAuthor: ${book.author}\nGenre: ${book.genre || 'N/A'}\nYear: ${book.year_published || 'N/A'}\nDescription: ${book.description || 'No description available.'}`;

    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a helpful librarian. Summarize the given book in clear, short sentences. Output exactly one sentence per line. Do not use bullet points or numbering—only plain text, one sentence per line.',
        },
        {
          role: 'user',
          content: `Summarize this book in at most ${maxLines} sentences (one per line):\n\n${bookInfo}`,
        },
      ],
      temperature: 0.4,
    });

    const raw = completion.choices[0]?.message?.content?.trim() || '';
    const summary = raw
      .split(/\n+/)
      .map((s) => s.replace(/^[\d•\-*]\s*/, '').trim())
      .filter(Boolean)
      .slice(0, maxLines)
      .join('\n') || 'No summary generated.';

    res.json({ summary });
  } catch (err) {
    if (err.status === 429 || err.code === 'insufficient_quota' || err.code === 'rate_limit_exceeded') {
      return res.status(429).json({ error: 'AI service is temporarily unavailable. Try again later.' });
    }
    console.error('AI summarize error:', err);
    res.status(500).json({ error: 'Failed to summarize book' });
  }
});

/**
 * POST /api/ai/generate-profile-image
 * Uses the user's borrowing history to create a DALL-E prompt via ChatGPT, then generates
 * a profile image with DALL-E and saves it. Returns the URL to use as profile picture.
 * Requires auth and OPENAI_API_KEY.
 */
router.post('/generate-profile-image', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    if (!openai) {
      return res.status(503).json({ error: 'AI profile image requires OPENAI_API_KEY to be set on the server.' });
    }

    const borrowResult = await pool.query(
      `SELECT b.title, b.author, b.genre FROM borrowals r
       JOIN books b ON b.id = r.book_id
       WHERE r.user_id = $1
       ORDER BY r.borrowed_at DESC
       LIMIT 15`,
      [userId]
    );
    const books = borrowResult.rows;
    const bookContext =
      books.length > 0
        ? books.map((b) => `"${b.title}" by ${b.author} (${b.genre || 'N/A'})`).join('; ')
        : 'no borrowing history yet';

    const promptCompletion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: `You are an art director. Create a single, short prompt for DALL-E to generate a profile picture / avatar image.
Rules: Output ONLY the image prompt, no explanation. The image must be a stylized portrait or avatar (face/head style), suitable as a profile picture.
Base it on the user's reading taste from the books they borrowed. Use art style, mood, or theme inspired by those books (e.g. "watercolor portrait", "fantasy book lover avatar", "minimalist portrait in the style of classic literature").
Keep the prompt under 200 characters. Do not include any text or words in the image. No violence or inappropriate content.`,
        },
        {
          role: 'user',
          content: `Books this user has borrowed: ${bookContext}. Generate a DALL-E image prompt for their profile avatar.`,
        },
      ],
      temperature: 0.7,
    });
    const imagePrompt = (promptCompletion.choices[0]?.message?.content?.trim() || 'A friendly stylized portrait avatar of a book lover, warm colors, soft illustration style').slice(0, 400);

    const imageResponse = await openai.images.generate({
      model: 'dall-e-3',
      prompt: imagePrompt,
      n: 1,
      size: '1024x1024',
      quality: 'standard',
      response_format: 'url',
    });
    const imageUrl = imageResponse.data?.[0]?.url;
    if (!imageUrl) {
      return res.status(500).json({ error: 'Image generation did not return a URL.' });
    }

    const imageRes = await fetch(imageUrl);
    if (!imageRes.ok) {
      return res.status(500).json({ error: 'Failed to fetch generated image.' });
    }
    const buffer = Buffer.from(await imageRes.arrayBuffer());

    await fs.mkdir(AVATARS_DIR, { recursive: true });
    const filePath = path.join(AVATARS_DIR, `${userId}.png`);
    await fs.writeFile(filePath, buffer);

    const profileImageUrl = `/api/avatar/${userId}`;
    res.json({ profileImageUrl });
  } catch (err) {
    if (err.status === 429 || err.code === 'insufficient_quota' || err.code === 'rate_limit_exceeded') {
      return res.status(429).json({ error: 'AI service is temporarily unavailable. Try again later.' });
    }
    console.error('AI generate-profile-image error:', err);
    res.status(500).json({ error: 'Failed to generate profile image' });
  }
});

/**
 * POST /api/ai/generate-reading-summary
 * Generates a short reading profile summary for the current user based on their borrow history,
 * saves it to library_users.reading_summary, and returns it. Requires auth and OPENAI_API_KEY.
 */
/**
 * POST /api/ai/generate-theme
 * Extracts dominant colors from the user's borrowed books' cover images,
 * then uses OpenAI to create a cohesive theme (CSS variables). Requires auth and OPENAI_API_KEY.
 */
router.post('/generate-theme', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    if (!openai) {
      return res.status(503).json({ error: 'AI theme requires OPENAI_API_KEY to be set on the server.' });
    }

    const borrowResult = await pool.query(
      `SELECT b.id, b.cover_url FROM borrowals r
       JOIN books b ON b.id = r.book_id
       WHERE r.user_id = $1 AND b.cover_url IS NOT NULL AND b.cover_url != ''
       ORDER BY r.borrowed_at DESC
       LIMIT 30`,
      [userId]
    );
    const seen = new Set();
    const booksWithCovers = borrowResult.rows.filter((b) => {
      if (seen.has(b.id)) return false;
      if (!b.cover_url || (!b.cover_url.startsWith('http://') && !b.cover_url.startsWith('https://'))) return false;
      seen.add(b.id);
      return true;
    }).slice(0, 15);

    let hexColors = [];
    if (booksWithCovers.length > 0) {
      try {
        const { Vibrant } = await import('node-vibrant/node');
        for (const book of booksWithCovers.slice(0, 10)) {
          try {
            const imageRes = await fetch(book.cover_url, {
              signal: AbortSignal.timeout(5000),
              headers: { 'User-Agent': 'LibraryApp/1.0' },
            });
            if (!imageRes.ok) continue;
            const buffer = Buffer.from(await imageRes.arrayBuffer());
            const palette = await Vibrant.from(buffer).getPalette();
            const swatchKeys = ['Vibrant', 'Muted', 'DarkVibrant', 'DarkMuted', 'LightVibrant', 'LightMuted'];
            for (const key of swatchKeys) {
              const s = palette[key];
              if (s && typeof s.hex === 'string') hexColors.push(s.hex);
            }
          } catch (_) {
            /* skip failed cover */
          }
        }
        hexColors = [...new Set(hexColors)].slice(0, 20);
      } catch (vibrantErr) {
        console.warn('Theme color extraction failed, using fallback:', vibrantErr?.message || vibrantErr);
      }
    }

    const colorContext =
      hexColors.length > 0
        ? `These are dominant hex colors extracted from the user's borrowed book covers: ${hexColors.join(', ')}. Create a cohesive, readable theme that draws from this palette.`
        : 'The user has no book covers with extractable colors yet. Suggest a warm, inviting "library" theme (e.g. warm neutrals, soft greens or browns, good contrast for reading).';

    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: `You are a UI designer. Return ONLY valid JSON with no markdown or explanation. Keys must be exactly: bg, bgElevated, bgInput, bgMuted, border, text, textMuted, textDim, textSubtle, link, accent, accentHover, accentText, headerBorder. Each value must be a hex color string (e.g. "#1a1a1a"). Ensure sufficient contrast: text on bg and bgElevated must be readable. The theme should feel cohesive and suitable for a library web app.`,
        },
        {
          role: 'user',
          content: colorContext + '\n\nReturn the theme as a single JSON object with the keys listed above.',
        },
      ],
      temperature: 0.5,
    });

    const raw = completion.choices[0]?.message?.content?.trim() || '{}';
    let theme;
    try {
      theme = JSON.parse(raw.replace(/```json?\s*|\s*```/g, '').trim());
    } catch {
      return res.status(500).json({ error: 'AI returned invalid theme JSON.' });
    }

    const required = ['bg', 'bgElevated', 'bgInput', 'bgMuted', 'border', 'text', 'textMuted', 'link', 'accent', 'accentHover', 'accentText', 'headerBorder'];
    for (const key of required) {
      if (typeof theme[key] !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(theme[key])) {
        theme[key] = theme[key] || (key.includes('text') || key === 'link' ? '#eeeeee' : '#1a1a1a');
      }
    }
    theme.textDim = theme.textDim || theme.textMuted;
    theme.textSubtle = theme.textSubtle || theme.textMuted;
    theme.accentHover = theme.accentHover || theme.accent;

    res.json({ theme });
  } catch (err) {
    if (err.status === 429 || err.code === 'insufficient_quota' || err.code === 'rate_limit_exceeded') {
      return res.status(429).json({ error: 'AI service is temporarily unavailable. Try again later.' });
    }
    console.error('AI generate-theme error:', err);
    res.status(500).json({ error: 'Failed to generate theme' });
  }
});

router.post('/generate-reading-summary', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const userName = req.user.name || 'This reader';
    if (!openai) {
      return res.status(503).json({ error: 'Reading summary requires OPENAI_API_KEY to be set on the server.' });
    }

    const borrowResult = await pool.query(
      `SELECT b.title, b.author, b.genre, r.borrowed_at, r.returned_at
       FROM borrowals r
       JOIN books b ON b.id = r.book_id
       WHERE r.user_id = $1
       ORDER BY r.borrowed_at DESC
       LIMIT 30`,
      [userId]
    );
    const rows = borrowResult.rows;
    const bookList =
      rows.length > 0
        ? rows.map(
            (r) =>
              `"${r.title}" by ${r.author} (${r.genre || 'N/A'}) - ${r.returned_at ? 'returned' : 'currently borrowed'}`
          ).join('\n')
        : 'No books borrowed yet.';

    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: `You are a friendly librarian. Write a short "reading profile" summary for this user (2 to 4 sentences).
Base it only on the list of books they have borrowed. Mention genres they enjoy, favorite authors if evident, and overall reading style (e.g. "loves fantasy", "explores classics").
Write in the second person ("You enjoy...") or third person ("This reader..."). Keep it warm and concise. No bullet points—plain paragraphs only.`,
        },
        {
          role: 'user',
          content: `User name: ${userName}\n\nBooks borrowed:\n${bookList}\n\nWrite their reading profile summary.`,
        },
      ],
      temperature: 0.6,
    });

    const summary = (completion.choices[0]?.message?.content?.trim() || '').slice(0, 2000);
    if (!summary) {
      return res.status(500).json({ error: 'Summary generation returned empty text.' });
    }

    await pool.query('UPDATE library_users SET reading_summary = $1 WHERE id = $2', [summary, userId]);

    res.json({ summary });
  } catch (err) {
    if (err.status === 429 || err.code === 'insufficient_quota' || err.code === 'rate_limit_exceeded') {
      return res.status(429).json({ error: 'AI service is temporarily unavailable. Try again later.' });
    }
    console.error('AI generate-reading-summary error:', err);
    res.status(500).json({ error: 'Failed to generate reading summary' });
  }
});

export default router;
