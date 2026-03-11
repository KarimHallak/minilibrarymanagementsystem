import pool from './pool.js';
import 'dotenv/config';

const schema = `
-- Auth: library users (email, password, name, is_admin, profile_picture_url)
CREATE TABLE IF NOT EXISTS library_users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name VARCHAR(255) NOT NULL,
  is_admin BOOLEAN NOT NULL DEFAULT false,
  profile_picture_url TEXT,
  reading_summary TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE library_users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE library_users ADD COLUMN IF NOT EXISTS profile_picture_url TEXT;
ALTER TABLE library_users ADD COLUMN IF NOT EXISTS reading_summary TEXT;

CREATE TABLE IF NOT EXISTS books (
  id SERIAL PRIMARY KEY,
  title VARCHAR(500) NOT NULL,
  author VARCHAR(255) NOT NULL,
  isbn VARCHAR(20),
  genre VARCHAR(100),
  year_published INT,
  description TEXT,
  cover_url TEXT,
  total_copies INT NOT NULL DEFAULT 1,
  available_copies INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_books_title ON books(title);
CREATE INDEX IF NOT EXISTS idx_books_author ON books(author);

CREATE TABLE IF NOT EXISTS borrowals (
  id SERIAL PRIMARY KEY,
  book_id INT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES library_users(id) ON DELETE CASCADE,
  borrowed_at TIMESTAMPTZ DEFAULT NOW(),
  returned_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_borrowals_user ON borrowals(user_id);
CREATE INDEX IF NOT EXISTS idx_borrowals_book ON borrowals(book_id);

-- Fix: if borrowals was created with FK to "users", point it to library_users instead
ALTER TABLE borrowals DROP CONSTRAINT IF EXISTS borrowals_user_id_fkey;
ALTER TABLE borrowals ADD CONSTRAINT borrowals_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES library_users(id) ON DELETE CASCADE;
`;

async function init() {
  const client = await pool.connect();
  try {
    await client.query(schema);
    console.log('Database schema initialized.');
  } finally {
    client.release();
    await pool.end();
  }
}

init().catch((e) => {
  console.error(e);
  process.exit(1);
});
