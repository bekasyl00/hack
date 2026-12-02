# Everyday starter

Local Node.js starter for an Everyday hackathon project. The API implementation and tests are JavaScript running directly on Node.js; the shared Zod contracts and Vue frontend use TypeScript. It contains a Fastify API, SQLite persistence (SQL.js), cookie sessions and a local-only assistant mock. No paid model calls are configured.

## Requirements

- Node.js 24 (`nvm use`, or install the version recorded in `.nvmrc`)
- npm 11 or newer

## Start locally

```sh
cp .env.example .env
cp apps/web/.env.local.example apps/web/.env.local
npm ci
npm run db:migrate
npm run dev
```

The API listens at `http://127.0.0.1:3000`; Vite listens at `http://localhost:5173` and proxies `/api` to the API. The web env file switches the frontend from browser demo mode to the real API. Set `WEB_ORIGIN` in `.env` to the frontend origin if it differs from `http://localhost:5173`. For a production build use `npm run build` followed by `npm start -w @everyday/api`.

## API contract

Shared schemas and TypeScript types are in `packages/contracts`. API base path is `/api/v1`; `GET /health` and `GET /api/v1/health` both return `200 {"status":"ok"}`.

Register:

```sh
curl -i -c /tmp/everyday-cookie.txt -H 'content-type: application/json' \
  -d '{"email":"demo@example.com","password":"password-123"}' \
  http://127.0.0.1:3000/api/v1/auth/register
```

Successful response: `201 {"user":{"id":"<uuid>","email":"demo@example.com"}}`; the session is an HttpOnly, SameSite=Lax cookie. Errors use `{"error":{"code":"email_taken"}}`.

Send a question with an explicitly selected point:

```sh
curl -b /tmp/everyday-cookie.txt -H 'content-type: application/json' \
  -d '{"text":"Какую точку я выбрал?","locale":"ru","location":{"lat":51.13,"lng":71.43}}' \
  http://127.0.0.1:3000/api/v1/chat/messages
```

Response example (IDs and timestamps are generated):

```json
{
  "conversationId": "<uuid>",
  "userMessage": {"id":"<uuid>","role":"user","text":"Какую точку я выбрал?","createdAt":"2026-12-01T12:00:00.000Z"},
  "assistantMessage": {"id":"<uuid>","role":"assistant","text":"Принял точку: 51.13, 71.43. Я учту её в ответе.","createdAt":"2026-12-01T12:00:00.001Z"}
}
```

Pass the returned `conversationId` on the next message. Read history with `GET /api/v1/chat/conversations/:id/messages`, check the session with `GET /api/v1/auth/me`, and revoke it with `POST /api/v1/auth/logout`. Logout then clears the browser cookie. To omit location, leave `location` out of the request. Locale must be `ru`, `kk` or `en`; `lat` must be in −90…90 and `lng` in −180…180. Chat input and assistant output are limited to 4,000 characters and each conversation to 40 messages.

The deterministic mock replies in the selected language and includes an attached point. Set `MOCK_ASSISTANT_FAIL=true` to verify the `503 assistant_unavailable` flow; neither user nor assistant message is saved when the provider fails. Replace `LocalMockAssistant` with a real provider only after the hackathon brief is known.

## Checks

```sh
npm run typecheck
npm run build
npm test
```

SQLite file is created under `data/everyday.sqlite` and excluded from Git. Development sessions use `Secure=false` on localhost; set `COOKIE_SECURE=true` behind HTTPS. The starter uses an in-process rate limiter and is intended for a single local server process.
