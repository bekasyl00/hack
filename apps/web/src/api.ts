import { dictionaries, type Locale } from "./i18n";
export type User = { id: string; email: string };
export type Point = { lat: number; lng: number };
export type Message = {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: string;
};
type Input = {
  text: string;
  locale: Locale;
  conversationId?: string;
  location?: Point;
};
type Pair = {
  conversationId: string;
  userMessage: Message;
  assistantMessage: Message;
};
type Credentials = { email: string; password: string };
interface Client {
  me(): Promise<User>;
  auth(mode: "login" | "register", credentials: Credentials): Promise<User>;
  logout(): Promise<void>;
  history(id: string): Promise<Message[]>;
  send(input: Input): Promise<Pair>;
}
export const demo = import.meta.env.VITE_API_MODE !== "http";
async function request<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch("/api/v1" + path, {
    method: body === undefined ? "GET" : "POST",
    credentials: "same-origin",
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const code = (await res.json().catch(() => null))?.error?.code;
    if (res.status === 401 && !path.startsWith("/auth/"))
      window.dispatchEvent(new Event("session-expired"));
    throw Error(code || "unavailable");
  }
  return res.status === 204 ? (undefined as T) : res.json();
}
const http: Client = {
  async me() {
    return (await request<{ user: User }>("/auth/me")).user;
  },
  async auth(mode, body) {
    return (await request<{ user: User }>("/auth/" + mode, body)).user;
  },
  logout: () => request("/auth/logout", {}),
  async history(id) {
    return (
      await request<{ messages: Message[] }>(
        "/chat/conversations/" + encodeURIComponent(id) + "/messages",
      )
    ).messages;
  },
  send: (body) => request("/chat/messages", body),
};
function read<T>(key: string, fallback: T): T {
  const raw = localStorage.getItem("everyday.demo." + key);
  return raw ? JSON.parse(raw) : fallback;
}
function save(key: string, value: unknown) {
  localStorage.setItem("everyday.demo." + key, JSON.stringify(value));
}
type Account = User & { proof: string };
async function proof(password: string, salt: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: new TextEncoder().encode(salt),
      iterations: 160000,
      hash: "SHA-256",
    },
    key,
    256,
  );
  return Array.from(new Uint8Array(bits), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
const mock: Client = {
  async me() {
    const user = read<User | null>("session", null);
    if (!user) throw Error("unauthenticated");
    return user;
  },
  async auth(mode, { email, password }) {
    email = email.toLowerCase().trim();
    const accounts = read<Account[]>("accounts", []);
    let record = accounts.find((a) => a.email === email);
    if (mode === "register") {
      if (record) throw Error("email_taken");
      const id = crypto.randomUUID();
      record = { email, id, proof: await proof(password, id) };
      save("accounts", [...accounts, record]);
    } else if (!record || (await proof(password, record.id)) !== record.proof)
      throw Error("invalid_credentials");
    const user = { email, id: record!.id };
    save("session", user);
    return user;
  },
  async logout() {
    save("session", null);
  },
  async history(id) {
    const user = await this.me();
    return read<Message[]>("chat." + user.id + "." + id, []);
  },
  async send(input) {
    const user = await this.me(),
      conversationId = input.conversationId || crypto.randomUUID();
    const words = dictionaries[input.locale];
    let answer =
      input.text === words.q1
        ? words.planReply
        : input.text === words.q2
          ? words.walkReply
          : words.mockReply;
    if (input.location)
      answer +=
        "\n" +
        words.pointReply +
        " · " +
        input.location.lat.toFixed(5) +
        ", " +
        input.location.lng.toFixed(5);
    const message = (role: Message["role"], text: string): Message => ({
      id: crypto.randomUUID(),
      role,
      text,
      createdAt: new Date().toISOString(),
    });
    const userMessage = message("user", input.text),
      assistantMessage = message("assistant", answer);
    await new Promise((resolve) => setTimeout(resolve, 260));
    save("chat." + user.id + "." + conversationId, [
      ...(await this.history(conversationId)),
      userMessage,
      assistantMessage,
    ]);
    return { conversationId, userMessage, assistantMessage };
  },
};
export const api = demo ? mock : http;
export function errorKey(error: unknown) {
  const key = error instanceof Error ? error.message : "";
  return Object.hasOwn(dictionaries.ru, key) ? key : "unavailable";
}
