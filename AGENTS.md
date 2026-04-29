# Repository Guidelines

## Project Structure & Module Organization

This repository is split into a Python backend and a TypeScript frontend.

- `backend/` contains the FastAPI app, LangGraph agent wiring, AG-UI helpers, sandbox execution, and Plotly iframe generation. The entry point is `backend/main.py`.
- `frontend/` contains a Next.js React app. App Router files live in `frontend/app/`, reusable UI in `frontend/components/`, and shared or legacy modules in `frontend/src/` and `frontend/lib/`.
- Static assets are in `frontend/public/` and `frontend/src/assets/`.
- Environment templates are `backend/.env.example` and `frontend/.env.example`.

## Build, Test, and Development Commands

Run frontend commands from `frontend/`:

- `npm install` installs frontend dependencies from `package-lock.json`.
- `npm run dev` starts the Next.js dev server on port `3000`.
- `npm run build` creates a production build.
- `npm run start` serves the production build.
- `npm run lint` runs the configured Next lint command.

Run backend commands from `backend/`:

- `python -m venv .venv && source .venv/bin/activate` creates and activates a local virtual environment.
- `pip install -r requirements.txt` installs backend dependencies.
- `uvicorn main:app --reload --port 8001` starts the backend API locally.

## Coding Style & Naming Conventions

Use TypeScript for frontend code and Python 3.10+ for backend code. Prefer 2-space indentation in `.ts` and `.tsx` files and 4-space indentation in Python. React components should use `PascalCase` filenames and exports, such as `ChartIframePanel.tsx`; utilities should use descriptive `camelCase` names. Keep backend modules lowercase with underscores, such as `agent_graph.py`.

## Testing Guidelines

No test suite is currently checked in. When adding tests, colocate frontend tests near the relevant component or under `frontend/__tests__/`, using `*.test.ts` or `*.test.tsx`. For backend tests, add `backend/tests/` with `test_*.py` files. Until automated coverage exists, verify changes with `npm run build`, `npm run lint`, and a backend `/health` check.

## Commit & Pull Request Guidelines

The existing history uses short, imperative commit subjects, for example `Initial project import for interactive learning app`. Keep commits focused, with subjects such as `Add chart iframe validation`. Pull requests should include a summary, testing performed, linked issues when available, screenshots for UI changes, and notes about environment variables or migration steps.

## Security & Configuration Tips

Do not commit API keys or local `.env` files. The backend only mounts the full LangGraph agent when `OPENAI_API_KEY` is set; otherwise `/agent` returns a configuration error. Set `NEXT_PUBLIC_AGENT_URL` in `frontend/.env` when the backend is not running at the default local URL.
