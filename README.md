<p align="center">
  <img src="frontend/public/Talvix_proper_logo.png" alt="Talvix" height="64" />
</p>

<p align="center">
  <strong>An applicant tracking system for teams that hire.</strong><br />
  Post jobs, publish a branded careers page, screen applicants and send offers — in one place.
</p>

<p align="center">
  <a href="https://talvix-six.vercel.app">Live app</a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#configuration">Configuration</a>
</p>

---

## Overview

Talvix covers the full hiring lifecycle, from a job posting to a signed offer. Companies work in isolated organizations with role-based access; candidates get a single profile they can use to apply to any company on the platform.

### For recruiting teams

- **Organizations and roles** — each company is a separate workspace. Owners manage settings and invite codes, admins manage the team and analytics, recruiters work the pipeline.
- **Job postings** — rich-text descriptions, optional PDF job descriptions, salary ranges in USD or INR, application deadlines, and draft / open / closed states.
- **Careers page builder** — a public, branded page at `/careers/<your-company>` with a live preview, brand colour and logo.
- **Applicant pipeline** — move candidates from *Applied* through screening, interviews and offer. Every applicant gets an automatic match score based on skills, experience and profile completeness.
- **Interviews and scorecards** — schedule interviews with meeting links and record structured feedback (communication, technical, culture).
- **Offer letters** — generate a PDF offer letter and send it to the candidate in one step.
- **Analytics** — hiring funnel, stage distribution and team activity for each organization.

### For candidates

- **Resume parsing** — upload a PDF and Talvix fills in skills, education, experience and phone number automatically.
- **Job board** — search and filter roles by title, location, work mode, job type, category and salary.
- **Application tracking** — follow each application's status, interview details and offers, and accept an offer online.
- **Email updates** — confirmation, status changes, interview invitations and offers are sent by email.

## Architecture

```
┌────────────────────────┐   HTTPS + Firebase ID token   ┌────────────────────────┐
│  Frontend (Vercel)     │ ────────────────────────────▶ │  Backend API (Render)  │
│  React 19 · Vite       │                               │  FastAPI · SQLAlchemy  │
│  Tailwind CSS 4        │                               │  Alembic migrations    │
└───────────┬────────────┘                               └──┬──────────┬──────────┘
            │ sign-in                                       │          │
            ▼                                               ▼          ▼
   Firebase Authentication                           PostgreSQL    Cloudinary (files)
                                                     (Supabase)    Resend (email)
```

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, React Router, Zustand, Lucide icons |
| Backend | FastAPI, SQLAlchemy 2, Alembic, Pydantic 2, pypdf, ReportLab |
| Auth | Firebase Authentication (client) verified with Firebase Admin (server) |
| Data and files | PostgreSQL on Supabase, Cloudinary for resumes, logos and offer letters |
| Email | Resend |
| Hosting | Vercel (frontend), Render via Docker (backend) |

### Repository layout

```
talvix/
├── backend/
│   ├── app/
│   │   ├── api/          # Route handlers (jobs, applications, organizations, ...)
│   │   ├── core/         # Auth, resume parser, scoring, uploads, email
│   │   ├── db/           # SQLAlchemy models and session
│   │   └── schemas/      # Pydantic request and response models
│   ├── alembic/          # Database migrations
│   └── tests/            # API and resume parser tests
├── frontend/
│   └── src/
│       ├── pages/        # Candidate, recruiter, admin and public pages
│       ├── components/   # Shared UI components
│       ├── store/        # Auth and organization state (Zustand)
│       └── services/     # API client and Firebase setup
└── docker-compose.yml
```

## Getting started

### Prerequisites

- Python 3.13 or newer
- Node.js 20.19 or newer (required by Vite 8)
- A PostgreSQL database (a free Supabase project works). SQLite is used automatically if no database URL is set.
- A Firebase project with Email/Password and Google sign-in enabled
- A Cloudinary account (for file uploads); a Resend API key is optional

### 1. Backend

```bash
cd backend
python -m venv venv
# Windows: venv\Scripts\activate    macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
```

Create `backend/.env` (see [Configuration](#configuration)), download your Firebase service account key to `backend/serviceAccountKey.json`, then run:

```bash
alembic upgrade head
uvicorn app.main:app --reload
```

The API runs at http://localhost:8000, with interactive docs at http://localhost:8000/docs.

### 2. Frontend

```bash
cd frontend
npm install
```

Create `frontend/.env` with your Firebase web config and `VITE_API_URL=http://localhost:8000`, then run:

```bash
npm run dev
```

The app runs at http://localhost:5173.

### Running with Docker

With both `.env` files and `serviceAccountKey.json` in place:

```bash
docker compose up --build -d
```

| Service | URL |
| --- | --- |
| Frontend | http://localhost:3000 |
| Backend API | http://localhost:8001 |

Stop everything with `docker compose down`.

## Configuration

Never commit `.env` files or `serviceAccountKey.json`; both are git-ignored and excluded from Docker images.

### Backend (`backend/.env`)

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Production | PostgreSQL connection string. Defaults to a local SQLite file. |
| `CLOUDINARY_CLOUD_NAME` | Yes | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Yes | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Yes | Cloudinary API secret |
| `FIREBASE_CREDENTIALS` | Production | Service account JSON as a single-line string. Locally, `serviceAccountKey.json` is used instead. |
| `RESEND_API_KEY` | No | Enables email. Without it, emails are printed to the server log. |
| `EXTRA_CORS_ORIGINS` | No | Comma-separated extra frontend origins, e.g. Vercel preview URLs |
| `RATE_LIMIT_ENABLED` | No | Set to `false` to turn off rate limiting (default `true`) |
| `TRUSTED_PROXY_HOPS` | No | Proxies in front of the API that append to `X-Forwarded-For` (default `1` for Render; use `0` when the API is exposed directly) |

### Frontend (`frontend/.env`)

| Variable | Description |
| --- | --- |
| `VITE_API_URL` | Backend base URL, e.g. `http://localhost:8000` |
| `VITE_FIREBASE_API_KEY` | Firebase web config |
| `VITE_FIREBASE_AUTH_DOMAIN` | Firebase web config |
| `VITE_FIREBASE_PROJECT_ID` | Firebase web config |
| `VITE_FIREBASE_STORAGE_BUCKET` | Firebase web config |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Firebase web config |
| `VITE_FIREBASE_APP_ID` | Firebase web config |
| `VITE_FIREBASE_MEASUREMENT_ID` | Firebase web config (optional) |

## Testing

The backend tests run against an in-memory database with authentication stubbed out, so they need no external services:

```bash
cd backend
python -m unittest discover -s tests -t .
```

They cover the resume parser and the API's access rules: what public endpoints expose, who can change jobs, applications and organizations, and upload validation.

Lint, type-check and build the frontend:

```bash
cd frontend
npm run lint
npm run build   # runs tsc -b, then vite build
```

GitHub Actions runs all of these on every push and pull request (`.github/workflows/ci.yml`).

## Deployment

- **Frontend:** Vercel, building from `frontend/` with `npm run build`. `frontend/vercel.json` handles client-side routing and security headers.
- **Backend:** Render, building `backend/Dockerfile`. Database migrations run automatically on start-up.
- **Dependencies:** Dependabot opens weekly update PRs. React and MUI packages are grouped so their versions stay in sync, and Python minor-version upgrades of the base image are done by hand.

## Security

- Every API request is authenticated with a Firebase ID token verified on the server; access to organization data is checked per request.
- Public endpoints return only public fields. Invite codes, owner details and recruiter notes are never exposed.
- Uploads are limited in size and checked by file content, not file name, and stored under random names.
- Requests are rate-limited per client, with tighter limits on invite-code joins, sign-up sync, uploads and applications.

If you find a vulnerability, please report it privately to the maintainers instead of opening a public issue.

## Contributing

1. Create a branch from `main`.
2. Keep changes focused, and add or update tests for backend behaviour.
3. Make sure the backend tests, `npm run lint` and `npm run build` pass.
4. Open a pull request describing what changed and why.

For larger changes, please open an issue first to discuss the approach.
