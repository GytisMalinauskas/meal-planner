# Meal Planner — Repo Conventions

## Stack
- **Backend:** Python 3.11+, FastAPI, Uvicorn, SQLAlchemy, Pydantic Settings (`backend/`). Managed with `uv`.
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS (`frontend/`).
- **Database:** SQLite for local dev (`meal_planner.db`), PostgreSQL-ready via SQLAlchemy.

## Architecture Rules
- Keep API routes thin (`backend/app/routers/`); put business logic and AI calls in `backend/app/services/`.
- Keep ORM models in `backend/app/models/` and Pydantic request/response schemas in `backend/app/schemas/`.
- Frontend API calls go through `frontend/src/api/` with shared TypeScript interfaces in `frontend/src/types/`.
- Never commit `.env` files, API keys, or local `.db` files.

## Verification
- Backend tests: `cd backend && uv run pytest`
- Frontend typecheck & build: `cd frontend && npm run build`

## Communication Style
- Always respond in Lithuanian with short, simple, structured answers.
- Use multiple-choice questions (`ask_question`) when clarifying requirements.
- Do not include intros or outros in responses.
- Only mention reloading `localhost` or restarting a server when a reload or restart is actually necessary.
- When asked for commit messages, group changes logically and output all `git add` / `git commit` commands in one single list.
