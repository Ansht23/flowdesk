import { Pool } from "pg";
import { randomBytes, createHash } from "node:crypto";
import { cookies } from "next/headers";
const root = globalThis as unknown as { flowdesk?: Pool };
export const db = (root.flowdesk ??= new Pool({
  connectionString: process.env.DATABASE_URL?.trim().replace(
    "sslmode=require",
    "sslmode=verify-full",
  ),
  max: 4,
  connectionTimeoutMillis: 10000,
}));
export const token = () => randomBytes(32).toString("hex");
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export async function identity(rotate = false) {
  const jar = await cookies(),
    key = "flowdesk_session";
  let id = jar.get(key)?.value;
  if (rotate || !id || !/^[a-f0-9]{64}$/.test(id)) {
    id = token();
    jar.set(key, id, {
      httpOnly: true,
      path: "/",
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 90,
    });
  }
  return hash(id);
}
export class Bad extends Error {}
export function check(ok: unknown, msg = "Invalid request"): asserts ok {
  if (!ok) throw new Bad(msg);
}
export function str(value: unknown, max = 120, min = 1) {
  check(
    typeof value === "string" &&
      value.trim().length >= min &&
      value.length <= max,
    "Check the length of your input.",
  );
  return value.trim();
}
export const reply = (value: unknown, status = 200) =>
  Response.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
export async function body(req: Request) {
  check(
    req.headers.get("x-app") === "flowdesk" &&
      req.headers.get("content-type") === "application/json",
  );
  const raw = await req.text();
  check(raw.length < 40000);
  const b = JSON.parse(raw);
  check(b && typeof b.action === "string");
  return b;
}
export function failure(e: unknown) {
  if (e instanceof Bad) return reply({ error: e.message }, 400);
  if (e instanceof SyntaxError) return reply({ error: "Invalid input" }, 400);
  console.error(
    "Database request failed",
    e instanceof Error ? e.name : "unknown",
    (e as { code?: string })?.code,
  );
  return reply(
    { error: "Could not complete that request. Please retry." },
    503,
  );
}
