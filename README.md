# CampusFind — AI-Powered Lost & Found System

Full-stack Lost & Found portal with a **React + Vite** frontend, **Python Flask** REST API backend, **SQLAlchemy / PostgreSQL** database, and **multimodal AI matching**.

## Project Structure

- `backend/` — Flask REST API (`app/`), SQLAlchemy models (`app/models.py`), AI embedding & ranking (`app/services/`), Alembic migrations (`migrations/`), and pytest suite (`tests/`).
- `frontend/` — React + Vite SPA with role-based portals (Student, Security Desk, Admin), Leaflet campus map, and Chart.js analytics.
- `vercel.json` — Multi-service Vercel configuration (`backend` on `/api/(.*)`, `frontend` on `/(.*)`).

## Local Development

### 1. Backend & Database
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
flask --app app:create_app run --port 5000
```

The backend creates the tables on startup. Use `flask --app app:create_app create-staff --help` to provision staff accounts. An administrator can add campus locations.

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```

### 3. Run Tests
```bash
PYTHONPATH=backend backend/.venv/bin/pytest backend/tests/test_campusfind.py -v
```

## Vercel Deployment (with PostgreSQL)

1. Import the repository into Vercel (uses `vercel.json` services mode).
2. Add a PostgreSQL database (e.g., Vercel Postgres / Neon) so `DATABASE_URL` or `POSTGRES_URL` is set.
3. Set `JWT_SECRET_KEY` in Vercel Environment Variables.
