import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { cookies } from "next/headers";

const db = new DatabaseSync(join(process.cwd(), "projectpilot.sqlite"));

db.exec(`
  PRAGMA busy_timeout = 3000;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    expires_at INTEGER NOT NULL
  );
`);

const sessionDuration = 60 * 60 * 24 * 7;

function invalidCredentials() {
  return Response.json(
    { error: "Adresse e-mail ou mot de passe incorrect." },
    { status: 401 },
  );
}

export async function POST(request: Request) {
  const data = await request.json().catch(() => null);
  const email = typeof data?.email === "string" ? data.email.trim().toLowerCase() : "";
  const password = typeof data?.password === "string" ? data.password : "";

  if (!email || email.length > 254 || !password || password.length > 128) {
    return invalidCredentials();
  }

  const user = db.prepare(`
    SELECT id, password_hash, password_salt
    FROM users
    WHERE email = ?
  `).get(email) as
    | { id: number; password_hash: string; password_salt: string }
    | undefined;

  const salt = user ? Buffer.from(user.password_salt, "hex") : Buffer.alloc(16);

  const hash = await new Promise<Buffer>((resolve, reject) => {
    const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
    scrypt(password, salt, 64, options, (error, result) => {
      if (error) reject(error);
      else resolve(result);
    });
  });

  if (!user || !timingSafeEqual(hash, Buffer.from(user.password_hash, "hex"))) {
    return invalidCredentials();
  }

  const token = randomBytes(32).toString("hex");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const expiresAt = Math.floor(Date.now() / 1000) + sessionDuration;

  db.prepare(`
    INSERT INTO sessions (token_hash, user_id, expires_at)
    VALUES (?, ?, ?)
  `).run(tokenHash, user.id, expiresAt);

  const cookieStore = await cookies();
  cookieStore.set("projectpilot_session", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: sessionDuration,
  });

  return Response.json({ message: "Connexion réussie." });
}