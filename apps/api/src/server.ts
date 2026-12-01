import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import cookie from '@fastify/cookie';
import { randomBytes, randomUUID, scrypt as scryptCb, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import {
  ApiErrorSchema, ChatInputSchema, LoginInputSchema, RegisterInputSchema,
  type Locale, type Message, type User, type Point
} from '@everyday/contracts';
import { all, get, openDatabase, run, closeDatabase } from './db';
import { LocalMockAssistant, type AssistantProvider } from './assistant';

const scrypt = promisify(scryptCb);
const COOKIE_NAME = 'everyday_session';
const COOKIE_PATH = '/api/v1';
const MAX_MESSAGES = 40;
const MAX_TEXT = 4000;
const authAttempts = new Map<string, { count: number; since: number }>();

type UserRow = { id: string; email: string; password_hash?: string };
type SessionRow = { user_id: string; expires_at: string };
type MessageRow = { id: string; role: 'user' | 'assistant'; text: string; created_at: string };

function publicUser(row: UserRow): User { return { id: row.id, email: row.email }; }
function error(code: string): { error: { code: string } } { return ApiErrorSchema.parse({ error: { code } }); }
function normalizeEmail(email: string): string { return email.trim().normalize('NFKC').toLowerCase(); }
function tokenHash(token: string): string { return createHash('sha256').update(token).digest('hex'); }
function toMessage(row: MessageRow): Message { return { id: row.id, role: row.role, text: row.text, createdAt: row.created_at }; }
function validOrigin(request: FastifyRequest): boolean {
  const origin = request.headers.origin;
  return !origin || origin === (process.env.WEB_ORIGIN ?? 'http://localhost:5173');
}
function cookieOptions(request?: FastifyRequest) {
  const secure = process.env.COOKIE_SECURE === 'true' || request?.protocol === 'https';
  return { path: COOKIE_PATH, httpOnly: true, sameSite: 'lax' as const, secure, maxAge: Number(process.env.SESSION_TTL_DAYS ?? 14) * 86400 };
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await scrypt(password, salt, 64) as Buffer;
  return `${salt.toString('hex')}:${derived.toString('hex')}`;
}
async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const [saltHex, hashHex] = encoded.split(':');
  if (!saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = await scrypt(password, Buffer.from(saltHex, 'hex'), expected.length) as Buffer;
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function buildServer(options: { assistant?: AssistantProvider; dbPath?: string } = {}): Promise<FastifyInstance> {
  await openDatabase(options.dbPath);
  const app = Fastify({ logger: true, bodyLimit: 32 * 1024 });
  const assistant = options.assistant ?? new LocalMockAssistant();
  await app.register(cookie);

  app.setErrorHandler((err, request, reply) => {
    request.log.error(err);
    reply.status(500).send(error('internal_error'));
  });
  app.addHook('onRequest', async (request, reply) => {
    if (!validOrigin(request)) return reply.status(403).send(error('invalid_origin'));
    // Keep a small in-process request limit for the hackathon template.
    const now = Date.now();
    const key = request.ip;
    const current = rateLimits.get(key) ?? { count: 0, since: now };
    if (now - current.since > 60_000) { current.count = 0; current.since = now; }
    current.count += 1;
    rateLimits.set(key, current);
    if (current.count > 120) return reply.status(429).send(error('rate_limited'));
  });

  const health = async () => ({ status: 'ok' as const });
  app.get('/health', health);
  app.get('/api/v1/health', health);

  async function currentUser(request: FastifyRequest): Promise<UserRow | undefined> {
    const token = request.cookies[COOKIE_NAME];
    if (!token) return undefined;
    const session = get<SessionRow>('SELECT user_id, expires_at FROM sessions WHERE token_hash = ?', [tokenHash(token)]);
    if (!session || new Date(session.expires_at).getTime() <= Date.now()) {
      if (session) run('DELETE FROM sessions WHERE token_hash = ?', [tokenHash(token)]);
      return undefined;
    }
    return get<UserRow>('SELECT id, email FROM users WHERE id = ?', [session.user_id]);
  }
  async function requireUser(request: FastifyRequest, reply: { status: (code: number) => { send: (body: unknown) => unknown } }): Promise<UserRow | undefined> {
    const user = await currentUser(request);
    if (!user) { reply.status(401).send(error('unauthenticated')); return undefined; }
    return user;
  }
  async function issueSession(userId: string, reply: { setCookie: (name: string, value: string, options: object) => unknown }, request: FastifyRequest): Promise<void> {
    const token = randomBytes(32).toString('base64url');
    const expiry = new Date(Date.now() + Number(process.env.SESSION_TTL_DAYS ?? 14) * 86400_000).toISOString();
    run('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)', [tokenHash(token), userId, expiry]);
    reply.setCookie(COOKIE_NAME, token, cookieOptions(request));
  }

  app.post('/api/v1/auth/register', async (request, reply) => {
    const parsed = RegisterInputSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(422).send(error('invalid_input'));
    const email = normalizeEmail(parsed.data.email);
    if (get('SELECT id FROM users WHERE email = ?', [email])) return reply.status(409).send(error('email_taken'));
    const id = randomUUID();
    const now = new Date().toISOString();
    const passwordHash = await hashPassword(parsed.data.password);
    run('INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)', [id, email, passwordHash, now]);
    await issueSession(id, reply, request);
    return reply.status(201).send({ user: { id, email } satisfies User });
  });
  app.post('/api/v1/auth/login', async (request, reply) => {
    const parsed = LoginInputSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(422).send(error('invalid_input'));
    const ip = request.ip;
    const attempts = authAttempts.get(ip) ?? { count: 0, since: Date.now() };
    if (Date.now() - attempts.since > 15 * 60_000) { attempts.count = 0; attempts.since = Date.now(); }
    if (attempts.count >= 10) return reply.status(429).send(error('rate_limited'));
    const row = get<UserRow>('SELECT id, email, password_hash FROM users WHERE email = ?', [normalizeEmail(parsed.data.email)]);
    if (!row?.password_hash || !(await verifyPassword(parsed.data.password, row.password_hash))) {
      attempts.count += 1; authAttempts.set(ip, attempts);
      return reply.status(401).send(error('invalid_credentials'));
    }
    attempts.count = 0; authAttempts.set(ip, attempts);
    await issueSession(row.id, reply, request);
    return reply.send({ user: publicUser(row) });
  });
  app.get('/api/v1/auth/me', async (request, reply) => {
    const user = await requireUser(request, reply);
    return user ? { user: publicUser(user) } : reply;
  });
  app.post('/api/v1/auth/logout', async (request, reply) => {
    const token = request.cookies[COOKIE_NAME];
    if (token) run('DELETE FROM sessions WHERE token_hash = ?', [tokenHash(token)]);
    reply.clearCookie(COOKIE_NAME, { path: COOKIE_PATH, httpOnly: true, sameSite: 'lax', secure: process.env.COOKIE_SECURE === 'true' || request.protocol === 'https' });
    return reply.status(204).send();
  });

  app.post('/api/v1/chat/messages', async (request, reply) => {
    const user = await requireUser(request, reply);
    if (!user) return reply;
    const parsed = ChatInputSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(422).send(error('invalid_input'));
    const input = parsed.data;
    const convId = input.conversationId ?? randomUUID();
    if (input.conversationId && !get('SELECT id FROM conversations WHERE id = ? AND user_id = ?', [convId, user.id])) return reply.status(404).send(error('conversation_not_found'));
    const count = input.conversationId ? get<{ count: number }>('SELECT COUNT(*) AS count FROM messages WHERE conversation_id = ?', [convId])?.count ?? 0 : 0;
    if (count >= MAX_MESSAGES) return reply.status(429).send(error('rate_limited'));
    if (input.text.length > MAX_TEXT) return reply.status(422).send(error('invalid_input'));
    const existing = input.conversationId ? all<MessageRow>('SELECT id, role, text, created_at FROM messages WHERE conversation_id = ? ORDER BY created_at', [convId]).map(toMessage) : [];
    const now = new Date().toISOString();
    const userMessage: Message = { id: randomUUID(), role: 'user', text: input.text, createdAt: now };
    let answer: string;
    let timeout: NodeJS.Timeout | undefined;
    try {
      answer = await Promise.race([
        assistant.respond({ history: [...existing, userMessage], locale: input.locale as Locale, location: input.location as Point | undefined }),
        new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new Error('Assistant timed out')), 12_000); })
      ]);
      if (!answer || answer.length > 4000) throw new Error('Invalid assistant response');
    } catch (err) {
      request.log.warn({ err }, 'Assistant provider failed');
      return reply.status(503).send(error('assistant_unavailable'));
    } finally {
      if (timeout) clearTimeout(timeout);
    }
    const assistantMessage: Message = { id: randomUUID(), role: 'assistant', text: answer, createdAt: new Date().toISOString() };
    if (!input.conversationId) run('INSERT INTO conversations (id, user_id, created_at) VALUES (?, ?, ?)', [convId, user.id, now]);
    run('INSERT INTO messages (id, conversation_id, role, text, created_at) VALUES (?, ?, ?, ?, ?)', [userMessage.id, convId, userMessage.role, userMessage.text, userMessage.createdAt]);
    run('INSERT INTO messages (id, conversation_id, role, text, created_at) VALUES (?, ?, ?, ?, ?)', [assistantMessage.id, convId, assistantMessage.role, assistantMessage.text, assistantMessage.createdAt]);
    return { conversationId: convId, userMessage, assistantMessage };
  });
  app.get<{ Params: { id: string } }>('/api/v1/chat/conversations/:id/messages', async (request, reply) => {
    const user = await requireUser(request, reply);
    if (!user) return reply;
    const conversationId = request.params.id;
    const owns = get('SELECT id FROM conversations WHERE id = ? AND user_id = ?', [conversationId, user.id]);
    if (!owns) return reply.status(404).send(error('conversation_not_found'));
    const rows = all<MessageRow>('SELECT id, role, text, created_at FROM messages WHERE conversation_id = ? ORDER BY created_at, rowid', [conversationId]);
    return { messages: rows.map(toMessage) };
  });

  app.addHook('onClose', async () => closeDatabase());
  return app;
}

const rateLimits = new Map<string, { count: number; since: number }>();

if (require.main === module) {
  const host = process.env.HOST ?? '127.0.0.1';
  const port = Number(process.env.PORT ?? 3000);
  buildServer().then((app) => app.listen({ host, port })).catch((err) => { console.error(err); process.exit(1); });
}
