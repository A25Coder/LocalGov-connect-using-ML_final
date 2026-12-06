# LocalGov Connect

LocalGov Connect is a civic issue reporting application that helps residents report problems in their area and helps the responsible government departments track and address them. Residents can submit an issue with its description, map location, and an optional image, then follow its status as work progresses.

## Features

- Submit and locate reports about local civic issues.
- Classify reports by category and severity using the machine-learning service, with keyword-based rules as part of the classification flow.
- Browse reports, filter by status, category, and severity, and view issues on a map.
- Like and comment on reports to help highlight community concerns.
- Receive notifications and review personal activity.
- Provide separate citizen and official sign-in flows, with administration pages for managing reports, departments, services, and analytics.

## Technology

- Frontend: React 19, Vite, React Router, Tailwind CSS, and Leaflet.
- Backend: Node.js, Express, PostgreSQL, Prisma ORM.
- Classification API: FastAPI with PyTorch and Transformers-based models.

## Project Structure

```text
frontend/localgov-connect-frontend/  React and Vite application
ml_space/                            FastAPI classification service and model files
backend/                             Node.js + Express + Prisma backend API
```

## Requirements

- Node.js 22.12 or newer and npm (required by the Prisma 7 Neon adapter).
- Python and pip for the machine-learning API.
- A Neon PostgreSQL project, or another PostgreSQL database.

## Setup

### 1. Configure Neon

In the Neon Console, select the branch for local development and copy both connection strings from **Connect**:

- Use the pooled URL (hostname includes `-pooler`) as `DATABASE_URL` for the running API.
- Use the direct URL (hostname has no `-pooler`) as `DATABASE_URL_UNPOOLED` for Prisma schema commands.

Do not use the example URLs in `backend/.env.example` as credentials; replace them with the values from your Neon project. Keep the two URLs pointed at the same branch.

### 2. Configure Backend

From the repository root, copy the example only if `backend/.env` does not already exist:

```powershell
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
```

Set the following values in `backend/.env`:

- `DATABASE_URL`: Neon pooled URL.
- `DATABASE_URL_UNPOOLED`: Neon direct URL.
- `JWT_SECRET`: a private random value; replace the example before deployment.
- `FRONTEND_URL`: frontend origin (default `http://localhost:5173`).
- `ML_API_URL`: ML API URL (default `http://127.0.0.1:8000`).

For local development, the backend can also read `DATABASE_URL` from `frontend/localgov-connect-frontend/.env.local`. Prisma CLI commands read `backend/.env` first and use the frontend env file as a fallback. For predictable behavior, set both database URLs in `backend/.env`. Never prefix database credentials with `VITE_` or commit populated env files.

### 3. Install and Setup Backend

```bash
npm --prefix backend install
npm --prefix backend run prisma:generate
npm --prefix backend run db:push
```

`db:push` creates or updates the tables in the configured database to match `backend/prisma/schema.prisma`. Confirm the Neon branch before running it. This repository currently has no checked-in Prisma migration files; use `db:push` for initial local setup, and create and commit migrations before adopting `prisma:migrate:deploy` for production.

The optional seed command is `npm --prefix backend run prisma:seed`. It creates the eight default departments and demo accounts (`admin@localgov.com` / `admin123` and `citizen@localgov.com` / `citizen123`). Run it only in a local development database; these public demo credentials are not suitable for production. The schema setup alone does not create user accounts.

### 4. Install frontend dependencies

```bash
npm --prefix frontend/localgov-connect-frontend install
```

### 5. Prepare the machine-learning API

Issue submission calls the ML API at `http://127.0.0.1:8000`. From the repository root, install the Python packages used by the service:

```bash
cd ml_space
python -m pip install fastapi uvicorn pydantic torch torchvision transformers pillow requests
```

The API loads `category_model.pth`, which is not included in the repository. Provide that trained model file in `ml_space` before starting the API. Do not commit private datasets, credentials, or locally generated model files unless they are intentionally approved project assets.

### 6. Run the application

Run each service in a separate terminal from the repository root.

**Terminal 1: ML API**
```bash
cd ml_space
uvicorn app:app --reload
```

**Terminal 2: Backend API**
```bash
npm --prefix backend run dev
```

**Terminal 3: Frontend**
```bash
npm --prefix frontend/localgov-connect-frontend run dev
```

Open the local URL printed by Vite (typically `http://localhost:5173`). The frontend calls `http://localhost:5000/api` by default. Set `VITE_API_BASE_URL` if the backend is hosted at a different URL.

### Accounts and Roles

Create a citizen account from `/signup`, then log in at `/login`. To grant your own account admin access, sign up first and update its role in the Neon SQL Editor:

```sql
UPDATE users
SET role = 'admin'
WHERE email = 'you@example.com'
RETURNING email, role;
```

Log out and sign in again at `/official-login` so the new admin role is used. Signup does not currently send verification email.

## Backend Commands

Run these commands from the repository root:

```bash
npm --prefix backend run dev
npm --prefix backend run start
npm --prefix backend run prisma:generate
npm --prefix backend run prisma:migrate:dev -- --name init
npm --prefix backend run prisma:migrate:deploy
npm --prefix backend run prisma:seed
npm --prefix backend run prisma:studio
npm --prefix backend run db:push
```

## Production Deployment

1. Set `NODE_ENV=production`, a strong `JWT_SECRET`, `FRONTEND_URL`, and both Neon URLs in the backend host's environment.
2. Create and commit Prisma migration files from a development branch before deploying schema changes. The repository currently has no migration files, so `prisma:migrate:deploy` has nothing to apply until an initial migration is created.
3. Run `npm run prisma:migrate:deploy` from `backend/` after migrations are committed.
4. Start the API with `npm start` from `backend/`.

## Frontend Commands

Run these commands from the repository root:

```bash
npm --prefix frontend/localgov-connect-frontend run dev
npm --prefix frontend/localgov-connect-frontend run build
npm --prefix frontend/localgov-connect-frontend run preview
npm --prefix frontend/localgov-connect-frontend run lint
```
