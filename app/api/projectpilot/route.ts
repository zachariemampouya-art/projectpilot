import { createHash } from "node:crypto";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { cookies } from "next/headers";

const db = new DatabaseSync(join(process.cwd(), "projectpilot.sqlite"));

db.exec(`
  PRAGMA busy_timeout = 3000;

  CREATE TABLE IF NOT EXISTS user_activity (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    message TEXT NOT NULL,
    task_id INTEGER,
    status TEXT CHECK (status IN ('todo', 'doing', 'done'))
  );

  CREATE INDEX IF NOT EXISTS user_activity_user_id_idx
  ON user_activity (user_id, id);
`);

const cards = new Map([
  [1, "Maquettes UI/UX"],
  [2, "Rédiger les contenus"],
  [3, "Intégration front-end"],
  [4, "Cadrage du projet"],
]);

const labels = new Map([
  ["todo", "À faire"],
  ["doing", "En cours"],
  ["done", "Terminé"],
]);

async function getUserId() {
  const token = (await cookies()).get("projectpilot_session")?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;

  const tokenHash = createHash("sha256").update(token).digest("hex");
  const now = Math.floor(Date.now() / 1000);

  const session = db.prepare(`
    SELECT sessions.user_id
    FROM sessions
    JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ? AND sessions.expires_at > ?
  `).get(tokenHash, now);

  return typeof session?.user_id === "number" ? session.user_id : null;
}

function readBoard(userId: number) {
  const statuses = db.prepare(`
    SELECT task_id AS taskId, status
    FROM user_activity
    WHERE id IN (
      SELECT MAX(id)
      FROM user_activity
      WHERE user_id = ? AND task_id IS NOT NULL
      GROUP BY task_id
    )
  `).all(userId);

  const updates = db.prepare(`
    SELECT message
    FROM user_activity
    WHERE user_id = ?
    ORDER BY id DESC
    LIMIT 50
  `).all(userId).map((row) => row.message);

  return Response.json(
    { statuses, updates },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

function loginRequired() {
  return Response.json(
    { error: "Connecte-toi pour accéder à ton tableau." },
    { status: 401 },
  );
}

export async function GET() {
  const userId = await getUserId();
  if (userId === null) return loginRequired();

  return readBoard(userId);
}

export async function POST(request: Request) {
  const userId = await getUserId();
  if (userId === null) return loginRequired();

  const data = await request.json().catch(() => null);

  if (data?.type === "message" && typeof data.message === "string") {
    const message = data.message.trim();

    if (!message || message.length > 160) {
      return Response.json(
        { error: "Le message doit contenir entre 1 et 160 caractères." },
        { status: 400 },
      );
    }

    db.prepare(`
      INSERT INTO user_activity (user_id, message)
      VALUES (?, ?)
    `).run(userId, message);

    return readBoard(userId);
  }

  if (data?.type === "move") {
    const title = cards.get(data.taskId);
    const label = labels.get(data.status);

    if (title && label) {
      db.prepare(`
        INSERT INTO user_activity (user_id, message, task_id, status)
        VALUES (?, ?, ?, ?)
      `).run(userId, `${title} → ${label}`, data.taskId, data.status);

      return readBoard(userId);
    }
  }

  return Response.json({ error: "Action invalide." }, { status: 400 });
}