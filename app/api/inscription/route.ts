import { randomBytes, scrypt } from "node:crypto";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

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
`);

function hashPassword(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

    scrypt(password, salt, 64, options, (error, hash) => {
      if (error) reject(error);
      else resolve(hash);
    });
  });
}

export async function POST(request: Request) {
  const data = await request.json().catch(() => null);

  const firstName = typeof data?.firstName === "string" ? data.firstName.trim() : "";
  const lastName = typeof data?.lastName === "string" ? data.lastName.trim() : "";
  const email = typeof data?.email === "string" ? data.email.trim().toLowerCase() : "";
  const password = typeof data?.password === "string" ? data.password : "";

  if (!firstName || !lastName || firstName.length > 100 || lastName.length > 100) {
    return Response.json({ error: "Vérifie le prénom et le nom." }, { status: 400 });
  }

  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ error: "Saisis une adresse e-mail valide." }, { status: 400 });
  }

  if (password.length < 15 || password.length > 128) {
    return Response.json(
      { error: "Le mot de passe doit contenir entre 15 et 128 caractères." },
      { status: 400 },
    );
  }

  const salt = randomBytes(16);
  const hash = await hashPassword(password, salt);

  const result = db.prepare(`
    INSERT INTO users (first_name, last_name, email, password_hash, password_salt)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(email) DO NOTHING
  `).run(firstName, lastName, email, hash.toString("hex"), salt.toString("hex"));

  if (result.changes === 0) {
    return Response.json(
      { error: "Un compte utilise déjà cette adresse e-mail." },
      { status: 409 },
    );
  }

  return Response.json({ message: "Ton compte a été créé." }, { status: 201 });
}