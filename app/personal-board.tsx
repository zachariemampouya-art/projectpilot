"use client";

import { useEffect, useState, type FormEvent } from "react";
import { getSupabase } from "./supabase";

const statuses = [
  { id: "todo", label: "À faire", color: "border-slate-200 bg-slate-50" },
  { id: "doing", label: "En cours", color: "border-violet-300 bg-violet-100" },
  { id: "done", label: "Terminé", color: "border-emerald-300 bg-emerald-50" },
] as const;

const priorities = [
  { id: "low", label: "Basse" },
  { id: "normal", label: "Normale" },
  { id: "high", label: "Haute" },
] as const;

type Task = {
  id: string;
  title: string;
  status: (typeof statuses)[number]["id"];
  priority: (typeof priorities)[number]["id"];
  due_date: string | null;
  archived: boolean;
};

type Activity = {
  id: number;
  message: string;
  created_at: string;
};

const taskFields = "id,title,status,priority,due_date,archived";
const fieldStyle = "min-h-11 min-w-0 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-900";
const buttonStyle = "min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50";

function localDate() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function formatDate(date: string) {
  return new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

function readActivity(userId: string) {
  return getSupabase()
    .from("projectpilot_personal_activity")
    .select("id,message,created_at")
    .eq("user_id", userId)
    .order("id", { ascending: false })
    .limit(20);
}

export default function PersonalBoard({ userId }: { userId: string }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [message, setMessage] = useState("");
  const [editor, setEditor] = useState<Task | "new" | null>(null);
  const [query, setQuery] = useState("");
  const [priority, setPriority] = useState("all");
  const [dueFilter, setDueFilter] = useState("all");
  const [showArchived, setShowArchived] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const [taskResult, logResult] = await Promise.all([
          getSupabase()
            .from("projectpilot_personal_tasks")
            .select(taskFields)
            .eq("user_id", userId)
            .order("created_at"),
          readActivity(userId),
        ]);

        if (taskResult.error) throw taskResult.error;
        if (logResult.error) throw logResult.error;
        if (cancelled) return;

        setTasks(taskResult.data as Task[]);
        setActivity(logResult.data);
        setLoaded(true);
      } catch (cause) {
        console.error("Chargement de l’espace projet impossible.", cause);
        if (!cancelled) setError("Impossible de charger votre espace projet.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [userId, attempt]);

  const today = localDate();
  const activeTasks = tasks.filter((task) => !task.archived);
  const completed = activeTasks.filter((task) => task.status === "done").length;
  const overdueCount = activeTasks.filter((task) =>
    task.status !== "done" && task.due_date !== null && task.due_date < today,
  ).length;
  const progress = activeTasks.length ? Math.round(completed / activeTasks.length * 100) : 0;
  const normalizedQuery = query.trim().toLocaleLowerCase("fr");

  const visibleTasks = tasks.filter((task) => {
    const overdue = task.status !== "done" && Boolean(task.due_date && task.due_date < today);
    return task.archived === showArchived
      && task.title.toLocaleLowerCase("fr").includes(normalizedQuery)
      && (priority === "all" || task.priority === priority)
      && (dueFilter === "all" || (dueFilter === "overdue" ? overdue : task.due_date === null));
  });

  async function saveTask(
    values: Partial<Pick<Task, "title" | "priority" | "due_date" | "status" | "archived">>,
    taskId: string | null,
    confirmation: string,
  ) {
    if (busy || !loaded) return;

    setBusy(true);
    setError("");
    setNotice("");

    try {
      const table = getSupabase().from("projectpilot_personal_tasks");
      const operation = taskId
        ? table.update(values).eq("id", taskId).eq("user_id", userId)
        : table.insert({ ...values, user_id: userId });

      const { data, error: saveError } = await operation.select(taskFields).single();
      if (saveError) throw saveError;

      const saved = data as Task;
      setTasks((current) => taskId
        ? current.map((task) => task.id === taskId ? saved : task)
        : [...current, saved],
      );
      setNotice(confirmation);

      if (values.title !== undefined) {
        setEditor(null);
        if (!taskId) {
          setShowArchived(false);
          setQuery("");
          setPriority("all");
          setDueFilter("all");
        }
      }

      const log = await readActivity(userId);
      if (log.error) {
        setError("La tâche a été enregistrée. Le fil d’activité n’a pas pu être actualisé.");
      } else {
        setActivity(log.data);
      }
    } catch (cause) {
      console.error("Enregistrement de la tâche impossible.", cause);
      setError("Impossible d’enregistrer cette modification. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  function submitTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = String(form.get("title") ?? "").trim();

    if (!title) {
      setError("Saisissez le titre de la tâche.");
      return;
    }

    const selectedPriority = String(form.get("priority") ?? "normal") as Task["priority"];
    const dueDate = String(form.get("due_date") ?? "") || null;
    const taskId = editor && editor !== "new" ? editor.id : null;

    void saveTask(
      { title, priority: selectedPriority, due_date: dueDate },
      taskId,
      taskId ? "Tâche modifiée." : "Tâche ajoutée dans « À faire ».",
    );
  }

  async function publishMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = message.trim();
    if (!text || busy) return;

    setBusy(true);
    setError("");
    setNotice("");

    try {
      const { data, error: publishError } = await getSupabase()
        .from("projectpilot_personal_activity")
        .insert({ user_id: userId, message: text })
        .select("id,message,created_at")
        .single();

      if (publishError) throw publishError;

      setActivity((current) => [data, ...current].slice(0, 20));
      setMessage("");
      setNotice("Mise à jour publiée.");
    } catch (cause) {
      console.error("Publication impossible.", cause);
      setError("Impossible de publier cette mise à jour. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-w-0 space-y-4 p-4 text-slate-950 sm:p-5" aria-busy={loading || busy}>
      {loading && <p role="status">Chargement du tableau…</p>}

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}

      {!loading && !loaded && (
        <button
          type="button"
          className={buttonStyle}
          onClick={() => {
            setError("");
            setLoading(true);
            setAttempt((current) => current + 1);
          }}
        >
          Réessayer
        </button>
      )}

      {loaded && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {statuses.map((status) => (
              <div key={status.id} className={`rounded-xl border p-3 ${status.color}`}>
                <p className="text-sm font-medium text-slate-700">{status.label}</p>
                <strong className="mt-1 block text-2xl tabular-nums">
                  {activeTasks.filter((task) => task.status === status.id).length}
                </strong>
              </div>
            ))}
            <button
              type="button"
              aria-pressed={!showArchived && dueFilter === "overdue"}
              onClick={() => {
                const alreadyActive = !showArchived && dueFilter === "overdue";
                setShowArchived(false);
                setDueFilter(alreadyActive ? "all" : "overdue");
                setQuery("");
                setPriority("all");
              }}
              className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-left text-amber-950 hover:border-amber-500 aria-pressed:border-amber-700 focus-visible:outline-2 focus-visible:outline-amber-700"
            >
              <span className="block text-sm font-medium">En retard</span>
              <strong className="mt-1 block text-2xl tabular-nums">{overdueCount}</strong>
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <strong>{completed} tâche(s) terminée(s) sur {activeTasks.length}</strong>
              <span>{progress} %</span>
            </div>
            <progress
              className="mt-2 h-2 w-full accent-violet-600"
              max={100}
              value={progress}
              aria-label="Progression de mon projet"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              aria-expanded={editor === "new"}
              disabled={busy}
              onClick={() => setEditor("new")}
              className="min-h-11 rounded-lg bg-violet-700 px-3 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-50"
            >
              Ajouter une tâche
            </button>
            <button
              type="button"
              aria-pressed={showArchived}
              className={buttonStyle}
              onClick={() => setShowArchived((current) => !current)}
            >
              {showArchived ? "Voir le tableau" : "Voir les archives"}
            </button>
          </div>

          {editor && (
            <form
              key={editor === "new" ? "new" : editor.id}
              onSubmit={submitTask}
              className="space-y-3 rounded-xl border border-violet-200 bg-white p-3"
            >
              <h3 className="font-semibold">{editor === "new" ? "Nouvelle tâche" : "Modifier la tâche"}</h3>
              <label className="block text-sm font-medium">
                Titre
                <input
                  name="title"
                  required
                  maxLength={80}
                  defaultValue={editor === "new" ? "" : editor.title}
                  className={fieldStyle}
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-medium">
                  Priorité
                  <select
                    name="priority"
                    defaultValue={editor === "new" ? "normal" : editor.priority}
                    className={fieldStyle}
                  >
                    {priorities.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                  </select>
                </label>
                <label className="block text-sm font-medium">
                  Échéance
                  <input
                    name="due_date"
                    type="date"
                    defaultValue={editor === "new" ? "" : editor.due_date ?? ""}
                    className={fieldStyle}
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={busy} className={buttonStyle}>Enregistrer</button>
                <button type="button" disabled={busy} className={buttonStyle} onClick={() => setEditor(null)}>
                  Annuler
                </button>
              </div>
            </form>
          )}

          <div className="grid gap-2 sm:grid-cols-3">
            <label className="text-sm font-medium">
              Recherche
              <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} className={fieldStyle} />
            </label>
            <label className="text-sm font-medium">
              Priorité
              <select value={priority} onChange={(event) => setPriority(event.target.value)} className={fieldStyle}>
                <option value="all">Toutes</option>
                {priorities.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium">
              Échéance
              <select value={dueFilter} onChange={(event) => setDueFilter(event.target.value)} className={fieldStyle}>
                <option value="all">Toutes</option>
                <option value="overdue">En retard</option>
                <option value="none">Sans échéance</option>
              </select>
            </label>
          </div>

          {showArchived && <h3 className="font-semibold">Tâches archivées</h3>}

          <div className="grid gap-4 md:grid-cols-3">
            {statuses.map((status) => {
              const cards = visibleTasks.filter((task) => task.status === status.id);

              return (
                <section key={status.id} aria-label={status.label} className="min-w-0 space-y-3 rounded-xl bg-slate-100 p-3">
                  <h3 className="flex justify-between gap-1 text-sm font-semibold">
                    {status.label}
                    <span>{cards.length}</span>
                  </h3>

                  {cards.length === 0 && <p className="text-sm text-slate-700">Aucune tâche</p>}

                  {cards.map((task) => {
                    const overdue = task.status !== "done" && task.due_date && task.due_date < today;

                    return (
                      <article key={task.id} className={`min-w-0 space-y-2 rounded-lg border p-3 ${status.color}`}>
                        <h4 className="break-words text-sm font-semibold">{task.title}</h4>
                        <p className="text-xs text-slate-700">
                          Priorité {priorities.find((item) => item.id === task.priority)?.label.toLowerCase()}
                        </p>

                        {task.due_date && (
                          <p className={`text-xs ${overdue ? "font-semibold text-red-800" : "text-slate-700"}`}>
                            {overdue ? "En retard · " : ""}
                            <time dateTime={task.due_date}>{formatDate(task.due_date)}</time>
                          </p>
                        )}

                        {!task.archived && (
                          <select
                            aria-label={`Statut de « ${task.title} »`}
                            value={task.status}
                            disabled={busy}
                            className={fieldStyle}
                            onChange={(event) => void saveTask(
                              { status: event.target.value as Task["status"] },
                              task.id,
                              "Statut mis à jour.",
                            )}
                          >
                            {statuses.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                          </select>
                        )}

                        <div className="flex flex-wrap gap-1">
                          {!task.archived && (
                            <button
                              type="button"
                              disabled={busy}
                              className={buttonStyle}
                              aria-label={`Modifier « ${task.title} »`}
                              onClick={() => setEditor(task)}
                            >
                              Modifier
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            className={buttonStyle}
                            aria-label={`${task.archived ? "Restaurer" : "Archiver"} « ${task.title} »`}
                            onClick={() => void saveTask(
                              { archived: !task.archived },
                              task.id,
                              task.archived ? "Tâche restaurée." : "Tâche archivée.",
                            )}
                          >
                            {task.archived ? "Restaurer" : "Archiver"}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </section>
              );
            })}
          </div>

          <p role="status" className="min-h-5 text-sm font-medium text-violet-800">{notice}</p>

          <section className="rounded-xl bg-white p-3" aria-label="Fil d’activité">
            <h3 className="font-semibold">Dernières actions</h3>
            {activity.length === 0 && (
              <p className="mt-2 text-sm text-slate-600">Les actions sur vos tâches apparaîtront ici.</p>
            )}
            <ol className="mt-2 max-h-40 space-y-2 overflow-auto text-sm text-slate-700">
              {activity.map((entry) => <li key={entry.id} className="break-words">{entry.message}</li>)}
            </ol>
            <form onSubmit={publishMessage} className="mt-3 flex flex-wrap gap-2">
              <label className="min-w-0 flex-1 basis-40 text-sm">
                Mise à jour
                <input
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  maxLength={160}
                  required
                  className={fieldStyle}
                />
              </label>
              <button type="submit" disabled={busy || !message.trim()} className={`${buttonStyle} self-end`}>
                Publier
              </button>
            </form>
          </section>
        </>
      )}
    </div>
  );
}