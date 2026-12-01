import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildServer } from '../src/server';
import type { AssistantProvider } from '../src/assistant';
import type { Message } from '@everyday/contracts';
import { get } from '../src/db';

const servers: FastifyInstance[] = [];
async function server(assistant?: AssistantProvider): Promise<FastifyInstance> {
  const app = await buildServer({ dbPath: ':memory:', assistant });
  await app.ready();
  servers.push(app);
  return app;
}
afterEach(async () => { for (const app of servers.splice(0)) await app.close(); });

async function register(app: FastifyInstance, email: string) {
  const response = await app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { email, password: 'password-123' } });
  assert.equal(response.statusCode, 201);
  const cookie = response.cookies[0];
  assert.ok(cookie?.value);
  return { user: response.json().user, cookie: `${cookie.name}=${cookie.value}` };
}

test('health endpoint and shared API response shape', async () => {
  const app = await server();
  const response = await app.inject({ method: 'GET', url: '/api/v1/health' });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { status: 'ok' });
});

test('registration normalizes email, duplicate and invalid credentials are rejected, logout revokes session', async () => {
  const app = await server();
  const first = await register(app, '  Demo@Example.com ');
  assert.equal(first.user.email, 'demo@example.com');
  const duplicate = await app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { email: 'DEMO@example.com', password: 'password-123' } });
  assert.equal(duplicate.statusCode, 409);
  const invalidLogin = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'demo@example.com', password: 'wrong-password' } });
  assert.equal(invalidLogin.statusCode, 401);
  const me = await app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { cookie: first.cookie } });
  assert.equal(me.statusCode, 200);
  const logout = await app.inject({ method: 'POST', url: '/api/v1/auth/logout', headers: { cookie: first.cookie } });
  assert.equal(logout.statusCode, 204);
  const replay = await app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { cookie: first.cookie } });
  assert.equal(replay.statusCode, 401);
});

test('chat persists history, passes selected point and isolates conversations by account', async () => {
  let received: { history: Message[]; location?: { lat: number; lng: number } } | undefined;
  const assistant: AssistantProvider = { async respond(input) { received = input; return `point:${input.location?.lat},${input.location?.lng}`; } };
  const app = await server(assistant);
  const a = await register(app, 'a@example.com');
  const b = await register(app, 'b@example.com');
  const payload = { text: 'Где я?', locale: 'ru', location: { lat: 51.13, lng: 71.43 } };
  const sent = await app.inject({ method: 'POST', url: '/api/v1/chat/messages', headers: { cookie: a.cookie }, payload });
  assert.equal(sent.statusCode, 200);
  assert.equal(received?.location?.lat, 51.13);
  const response = sent.json();
  assert.equal(response.assistantMessage.text, 'point:51.13,71.43');
  const second = await app.inject({ method: 'POST', url: '/api/v1/chat/messages', headers: { cookie: a.cookie }, payload: { text: 'Дальше?', locale: 'kk', conversationId: response.conversationId } });
  assert.equal(second.statusCode, 200);
  assert.equal(received?.history.length, 3);
  assert.equal(received?.location, undefined);
  const history = await app.inject({ method: 'GET', url: `/api/v1/chat/conversations/${response.conversationId}/messages`, headers: { cookie: a.cookie } });
  assert.equal(history.statusCode, 200);
  assert.equal(history.json().messages.length, 4);
  const чужойДиалог = await app.inject({ method: 'GET', url: `/api/v1/chat/conversations/${response.conversationId}/messages`, headers: { cookie: b.cookie } });
  assert.equal(чужойДиалог.statusCode, 404);
  const чужаяОтправка = await app.inject({ method: 'POST', url: '/api/v1/chat/messages', headers: { cookie: b.cookie }, payload: { text: 'hi', locale: 'en', conversationId: response.conversationId } });
  assert.equal(чужаяОтправка.statusCode, 404);
});

test('coordinates are validated and assistant failure does not persist a message pair', async () => {
  const failing: AssistantProvider = { async respond() { throw new Error('offline'); } };
  const app = await server(failing);
  const user = await register(app, 'person@example.com');
  const messagesBefore = get<{ count: number }>('SELECT COUNT(*) AS count FROM messages')?.count;
  const invalid = await app.inject({ method: 'POST', url: '/api/v1/chat/messages', headers: { cookie: user.cookie }, payload: { text: 'hello', locale: 'en', location: { lat: 91, lng: 10 } } });
  assert.equal(invalid.statusCode, 422);
  const unavailable = await app.inject({ method: 'POST', url: '/api/v1/chat/messages', headers: { cookie: user.cookie }, payload: { text: 'hello', locale: 'en' } });
  assert.equal(unavailable.statusCode, 503);
  assert.equal(unavailable.json().error.code, 'assistant_unavailable');
  assert.equal(get<{ count: number }>('SELECT COUNT(*) AS count FROM messages')?.count, messagesBefore);
});
