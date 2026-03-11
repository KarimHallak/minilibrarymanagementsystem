# Library Management System 3.0

A full-stack **library management app** with book catalog, borrowing, user accounts, and optional **AI-powered features** (recommendations, summaries, custom themes, and profile images). Built with **React (Vite)** and **Node.js (Express)** using **PostgreSQL** (e.g. [Neon](https://neon.tech)).

---

## Description

This project lets users **browse a book catalog**, **search** by title/author/genre, **borrow and return** books, and view **personalized recommendations**. **Admins** can add, edit, and delete books and **import many books at once** via CSV. The app includes **theming** (dark, light, and an **AI-generated theme** based on your borrowed books’ cover colors) and optional **OpenAI** integrations for recommendations, book summaries, reading profiles, and AI-generated profile pictures.

---

## Tech Stack

| Layer    | Technology |
|----------|------------|
| Frontend | React 18, Vite, React Router |
| Backend  | Node.js, Express |
| Database | PostgreSQL (Neon) |
| Auth     | JWT (email + password) |
| AI       | OpenAI API (GPT-4o-mini, DALL·E 3) — optional |

---

## Features

### Core

- **User accounts** — Sign up / log in with email, password, and name.
- **Book catalog** — List books with search, pagination, and configurable page size.
- **Borrow & return** — Check out and return books; track current and past borrows under **My books**.
- **Admin** — Add, edit, delete books; **CSV import** (drag-and-drop) for bulk uploads.
- **Themes** — Dark, Light, and **Custom (AI)** theme generated from your borrowed books’ cover colors.
- **Profile** — View and edit name and profile picture; AI-generated avatar and reading summary.

### AI Features

All AI features use the **OpenAI API** when `OPENAI_API_KEY` is set in `backend/.env`. Without it, recommendations use random picks and the other AI options are disabled.

| Feature | Description | Where |
|--------|-------------|--------|
| **Recommended for you** | Personalized book suggestions from the catalog using your borrow history (or random picks if no key). | **Recommended** page |
| **Summarize this book** | Short AI summary of a book; you choose how many lines (1–20). | Book cards (Home & Recommended); modal |
| **AI profile image** | DALL·E 3 generates a profile picture based on the books you’ve borrowed. | **Profile** → “Generate AI profile image” |
| **Custom (AI) theme** | Extracts colors from your borrowed books’ covers, then OpenAI suggests a cohesive theme (background, text, accent colors). | Header theme toggle → **Custom (AI)** → **Generate** / **Regenerate** |
| **Reading summary** | A short “reading profile” (2–4 sentences) based on your borrow history, stored in the database. | **Profile** → “My reading summary” → **Generate my reading summary** |

The **Recommended** page shows whether suggestions are **Using AI (OpenAI)** or **Using random picks** when the API is unavailable or not configured.

---

## Prerequisites

- **Node.js** 18+
- **PostgreSQL** (e.g. [Neon](https://neon.tech) free tier)
- **(Optional)** **OpenAI API key** for AI recommendations, summaries, theme, profile image, and reading summary

---

## Setup

### 1. Clone and open the project

```bash
git clone <your-repo-url>
cd "Library Managment System 3.0"
```

You should see `backend/`, `frontend/`, and at the root: `.env_example`, `.gitignore`, and this `README.md`.

### 2. Backend

#### Install dependencies

```bash
cd backend
npm install
```

#### Environment variables

Copy the example env from the **project root** into `backend/.env`:

```bash
# From project root "Library Managment System 3.0"
# Windows (PowerShell)
copy .env_example backend\.env

# macOS / Linux
cp .env_example backend/.env
```

Edit `backend/.env` and set:

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | PostgreSQL connection string (e.g. from [Neon](https://neon.tech)). Use `?sslmode=require`; if you see SSL warnings, try adding `&uselibpqcompat=true`. |
| `PORT` | Backend port (default `3002`). |
| `FRONTEND_URL` | Frontend origin (default `http://localhost:5175`). |
| `JWT_SECRET` | Long random string for signing JWTs (change in production). |
| `OPENAI_API_KEY` | *(Optional)* OpenAI API key for all AI features. Leave empty to disable AI. |

Example:

```env
DATABASE_URL=postgresql://user:password@ep-xxx.region.aws.neon.tech/neondb?sslmode=require
PORT=3002
FRONTEND_URL=http://localhost:5175
JWT_SECRET=your-long-random-secret
OPENAI_API_KEY=sk-...
```

#### Initialize the database

From the `backend` folder:

```bash
npm run db:init
```

This creates/updates tables: `library_users`, `books`, `borrowals`.

#### Run the backend

```bash
npm run dev
```

You should see: **Server running on http://localhost:3002**. Leave this terminal open.

### 3. Frontend

Open a **second terminal**:

```bash
cd "Library Managment System 3.0"
cd frontend
npm install
npm run dev
```

The app will be at **http://localhost:5175**. The frontend proxies `/api` to the backend in development.

---

## How to Use

1. **Open** [http://localhost:5175](http://localhost:5175) in your browser.
2. **Sign up** (Sign up → name, email, password).
3. **Browse** books on the home page; use the **search** box and **pagination** (and “Items per page” if you want).
4. **Borrow** a book (Borrow on a book card); see **My books** for current and returned items.
5. **Recommended for you** — Get AI or random suggestions; you can **Borrow** from there and use **Summarize this book**.
6. **Profile** — Edit name/photo, **Generate AI profile image**, and **Generate my reading summary** (both require `OPENAI_API_KEY`).
7. **Themes** — Use **Dark** / **Light** / **Custom (AI)** in the header. For Custom (AI), click **Generate** (or **Regenerate**) when logged in; the theme is based on your borrowed books’ cover colors.
8. **Admin** — To add/edit/delete books or use CSV import, make your user an admin in the database (see below).

### Making a user admin

In the [Neon](https://console.neon.tech) SQL editor (or any Postgres client) connected to your DB:

```sql
UPDATE library_users SET is_admin = true WHERE email = 'your@email.com';
```

Refresh the app; you’ll see an **Admin** badge and **Add book** plus CSV import on the home page.

---

## Project Structure

```
Library Managment System 3.0/
├── .env_example          # Copy to backend/.env
├── .gitignore
├── README.md
├── demo_books_100.csv    # Sample CSV for admin import
├── backend/
│   ├── src/
│   │   ├── db/           # pool.js, init.js (schema)
│   │   ├── middleware/   # auth, requireAdmin
│   │   ├── routes/       # auth, books, borrowals, ai
│   │   ├── config.js
│   │   └── server.js
│   ├── books_sample.csv
│   ├── package.json
│   └── .env              # Not in git; create from .env_example
├── frontend/
│   ├── src/
│   │   ├── components/   # Layout (navbar, theme toggle)
│   │   ├── context/      # AuthContext, ThemeContext
│   │   ├── pages/        # Home, Login, Signup, MyBooks, Recommended, Profile
│   │   ├── api.js
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   ├── vite.config.js    # port 5175, proxy /api → backend
│   └── package.json
└── ...
```

---

## Scripts

| Where   | Command           | Description |
|---------|-------------------|-------------|
| backend | `npm run dev`     | Start API with watch (port 3002) |
| backend | `npm run db:init` | Create/update DB tables |
| backend | `npm start`       | Start API (no watch) |
| frontend| `npm run dev`     | Start dev server (port 5175) |
| frontend| `npm run build`   | Production build → `dist/` |
| frontend| `npm run preview` | Preview production build |

---

## Troubleshooting

- **Backend won’t start** — Check that port 3002 is free and `DATABASE_URL` in `backend/.env` is correct.
- **Frontend can’t reach API** — Ensure the backend is running on 3002; Vite proxies `/api` to it.
- **Database / migration errors** — Run `npm run db:init` again from the `backend` folder.
- **“Admin access required”** — Run the `UPDATE library_users SET is_admin = true ...` SQL for your email.
- **SSL warning (pg)** — Add `&uselibpqcompat=true` to `DATABASE_URL` in `backend/.env` if you see pg SSL mode warnings.
- **AI features don’t work** — Set `OPENAI_API_KEY` in `backend/.env` and restart the backend. Recommendations still work without it (random picks).
