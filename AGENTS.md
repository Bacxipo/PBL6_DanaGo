# PBL6_DanaGo — Project Context

`danago-monorepo` (pnpm workspace + Python AI service) for the DanaGO travel platform.

## Services & Stack
- `api/` — NestJS 11 + Prisma 6 + PostgreSQL/Supabase (`PORT=5000`, `src/`).
- `web/` — Tourist web app, Next.js 16 + React 19 + Tailwind CSS 4 (`PORT=3000`). Calls `api` (`:5000`) and `ai_service` (`:8000`).
- `WebAdmin/` — Admin web app, Next.js (`PORT=3001`).
- `DanaGo/` — Mobile app, Flutter/Dart (`lib/screens/`, `lib/services/`, `lib/models/`).
- `ai_service/` — FastAPI + SentenceTransformer/vector search + trip planner & chatbot (`PORT=8000`, `api.py`, `trip_planner.py`, `chatbot.py`, `db_sync.py`, `modal_qwen_server.py`).
- `schema_postgresql.sql` & `data/` — Shared database schema and datasets.

## Common Commands
- Web: `pnpm dev:web` | API: `pnpm dev:api` | Admin: `pnpm dev:admin`
- Docker (api, web, admin): `pnpm docker:up` / `pnpm docker:down`
- API tests/lint: `pnpm --filter api test`, `pnpm --filter api lint`
- AI service (from `ai_service/`): `.\venv\Scripts\Activate.ps1; uvicorn api:app --port 8000 --reload`
- AI service tests: `python test_api.py` (inside `ai_service/`)

## Guardrails
- Never read or commit secrets in `.env` / `.env.local` (use `.env.example` for reference).
- Keep edits scoped to the requested service; check `docker-compose.yml` if ports or env vars change.
