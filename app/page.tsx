"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { getSupabase } from "./supabase";

const columns = [
  { id: "todo", label: "À faire", dot: "bg-slate-400" },
  { id: "doing", label: "En cours", dot: "bg-violet-500" },
  { id: "done", label: "Terminé", dot: "bg-emerald-500" },
] as const;

type Status = (typeof columns)[number]["id"];

const initialTasks: {
  id: number;
  title: string;
  category: string;
  owner: string;
  status: Status;
}[] = [
  { id: 1, title: "Maquettes UI/UX", category: "Design", owner: "AM", status: "todo" },
  { id: 2, title: "Rédiger les contenus", category: "Contenu", owner: "SK", status: "todo" },
  { id: 3, title: "Intégration front-end", category: "Développement", owner: "JD", status: "doing" },
  { id: 4, title: "Cadrage du projet", category: "Validation", owner: "AM", status: "done" },
];

const features = [
  ["Tableaux Kanban", "Visualisez les tâches, définissez les priorités et suivez leur progression."],
  ["Communication d’équipe", "Partagez les mises à jour au même endroit que les tâches."],
  ["Suivi de l’avancement", "Repérez les blocages et voyez ce qui reste à faire."],
  ["Validation des livrables", "Gardez une trace des tâches terminées et des livrables validés."],
  ["Responsabilités claires", "Identifiez qui est responsable de chaque action."],
  ["Gestion des échéances", "Planifiez les prochaines étapes et repérez les retards."],
];

const sectionLinks = [
  { href: "#accueil", label: "Accueil" },
  { href: "#fonctionnalites", label: "Fonctionnalités" },
  { href: "#demo", label: "Démo Kanban" },
  { href: "#faq", label: "FAQ" },
] as const;

const questions = [
  ["Qu’est-ce que ProjectPilot ?", "ProjectPilot est un prototype de plateforme collaborative pour organiser les tâches et suivre les projets en équipe."],
  ["Comment tester le tableau ?", "Glissez une carte dans une autre colonne ou utilisez sa flèche. Vous pouvez aussi publier un message dans le fil d’activité."],
  ["Mes modifications sont-elles enregistrées ?", "La démo conserve vos modifications pendant la visite. Le tableau retrouve son état initial au rechargement."],
];

export default function Home() {
  const [tasks, setTasks] = useState(initialTasks);
  const [updates, setUpdates] = useState<string[]>([]);
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [message, setMessage] = useState("");

  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadBoard() {
      try {
        const supabase = getSupabase();
        const {
          data: { session },
          error: sessionError,
        } = await supabase.auth.getSession();

        if (sessionError) throw sessionError;
        if (cancelled) return;
        setUser(session?.user ?? null);
        if (!session) return;

        const activity = supabase.from("projectpilot_activity");
        const [feed, ...positions] = await Promise.all([
          activity.select("message").order("id", { ascending: false }).limit(50),
          ...initialTasks.map((task) =>
            activity
              .select("status")
              .eq("task_id", task.id)
              .order("id", { ascending: false })
              .limit(1)
              .maybeSingle(),
          ),
        ]);

        if (feed.error) throw feed.error;

        const restoredTasks = initialTasks.map((task, index) => {
          const position = positions[index];
          if (position.error) throw position.error;

          const status = position.data?.status;
          if (status === "todo" || status === "doing" || status === "done") {
            return { ...task, status };
          }

          return task;
        });

        if (!cancelled) {
          setTasks(restoredTasks);
          setUpdates(feed.data.map((row) => row.message));
        }
      } catch (error) {
        if (!cancelled) setUser((current) => current ?? null);
        console.error("Impossible de charger le tableau Supabase.", error);
      }
    }

    void loadBoard();

    return () => {
      cancelled = true;
    };
  }, []);

  const nameParts = [user?.user_metadata.first_name, user?.user_metadata.last_name]
    .map((part) => (typeof part === "string" ? part.trim() : ""))
    .filter(Boolean);
  const profileName = nameParts.join(" ") || user?.email || "Mon compte";
  const initials = (nameParts.length ? nameParts : [profileName])
    .map((part) => Array.from(part)[0])
    .join("")
    .toLocaleUpperCase("fr");

  async function signOut() {
    setSigningOut(true);
    setSignOutError("");

    try {
      const { error } = await getSupabase().auth.signOut({ scope: "local" });
      if (error) throw error;
      window.location.reload();
    } catch (error) {
      console.error("Impossible de se déconnecter.", error);
      setSignOutError("La déconnexion a échoué. Réessaie.");
      setSigningOut(false);
    }
  }

  const done = tasks.filter((task) => task.status === "done").length;
  const progress = Math.round((done / tasks.length) * 100);

  async function saveActivity(entry: {
    message: string;
    task_id?: number;
    status?: Status;
  }) {
    try {
      const supabase = getSupabase();
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError) throw sessionError;

      if (!session) {
        alert("Connecte-toi pour enregistrer tes modifications.");
        return false;
      }

      const { error } = await supabase
        .from("projectpilot_activity")
        .insert(entry);

      if (error) throw error;

      setUpdates((current) => [entry.message, ...current].slice(0, 50));
      return true;
    } catch (error) {
      console.error(error);
      alert("Impossible d’enregistrer la modification dans Supabase.");
      return false;
    }
  }

  async function moveTask(id: number, status: Status) {
    const task = tasks.find((item) => item.id === id);
    const destination = columns.find((column) => column.id === status);

    if (!task || !destination || task.status === status) return;

    const saved = await saveActivity({
      task_id: id,
      status,
      message: `${task.title} → ${destination.label}`,
    });

    if (saved) {
      setTasks((current) =>
        current.map((item) => (item.id === id ? { ...item, status } : item)),
      );
    }
  }

  async function publishUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const text = message.trim();
    if (!text) return;

    if (await saveActivity({ message: text })) {
      setMessage("");
    }
  }

  return (
    <div id="accueil" className="min-h-screen bg-slate-50 font-sans text-slate-950 md:grid md:grid-cols-[12rem_minmax(0,1fr)] lg:grid-cols-[14rem_minmax(0,1fr)]">
      <header className="border-b border-white/10 bg-[#101126] text-white md:col-span-2">
        <div
          className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-6 py-5"
        >
          <a href="#accueil" className="text-2xl font-extrabold tracking-tight">
            Project<span className="text-violet-400">Pilot</span>
          </a>
          <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2 text-sm text-slate-300">
            {user ? (
              <details className="relative max-w-full">
                <summary className="flex max-w-full cursor-pointer list-none items-center gap-2 rounded-lg border border-white/20 px-3 py-2 font-semibold text-white hover:bg-white/10 [&::-webkit-details-marker]:hidden">
                  <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-violet-600 text-xs">
                    {initials}
                  </span>
                  <span className="max-w-44 truncate sm:max-w-56">{profileName}</span>
                  <span aria-hidden="true">▾</span>
                </summary>
                <div className="absolute left-0 z-20 mt-2 min-w-full rounded-xl border border-slate-200 bg-white p-2 text-slate-950 shadow-lg sm:left-auto sm:right-0">
                  <button
                    type="button"
                    onClick={signOut}
                    disabled={signingOut}
                    className="w-full whitespace-nowrap rounded-lg px-3 py-2 text-left hover:bg-violet-50 disabled:opacity-60"
                  >
                    {signingOut ? "Déconnexion…" : "Se déconnecter"}
                  </button>
                  {signOutError && (
                    <p role="alert" className="px-3 py-2 text-xs text-red-700">{signOutError}</p>
                  )}
                </div>
              </details>
            ) : user === null ? (
              <>
                <a href="/login" className="inline-flex items-center rounded-lg border border-white/30 px-3 py-2 font-semibold text-white hover:bg-white/10">
                  Se connecter
                </a>
                <a href="/inscription" className="inline-flex items-center rounded-lg bg-violet-600 px-3 py-2 font-semibold text-white hover:bg-violet-500">
                  S’inscrire
                </a>
              </>
            ) : null}
          </div>
        </div>
      </header>

      <aside className="sticky top-0 z-10 self-start border-b border-slate-200 bg-white md:static md:row-span-2 md:self-stretch md:border-b-0 md:border-r">
        <div className="px-4 py-3 md:sticky md:top-0 md:py-6">
          <button
            type="button"
            aria-expanded={navigationOpen}
            aria-controls="section-navigation"
            onClick={() => setNavigationOpen((open) => !open)}
            className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm font-semibold text-slate-800 hover:bg-violet-50 md:hidden"
          >
            Navigation
            <span aria-hidden="true">{navigationOpen ? "▴" : "▾"}</span>
          </button>

          <nav
            id="section-navigation"
            aria-label="Sections de ProjectPilot"
            className={navigationOpen ? "mt-2 md:mt-0" : "hidden md:block"}
          >
            <ul className="space-y-1">
              {sectionLinks.map(({ href, label }) => (
                <li key={href}>
                  <a
                    href={href}
                    onClick={() => setNavigationOpen(false)}
                    className="block rounded-lg px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-violet-50 hover:text-violet-800 focus-visible:outline-2 focus-visible:outline-violet-600"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </aside>

      <main className="min-w-0 md:col-start-2">
        <section className="bg-[radial-gradient(ellipse_at_top_right,#392464,#101126_65%)] text-white">
          <div className="mx-auto grid max-w-7xl items-center gap-12 px-6 py-16 xl:grid-cols-[0.85fr_1.15fr] lg:py-24">
            <div>
              <h1 className="text-5xl font-extrabold leading-tight tracking-tight sm:text-6xl">
                Vos projets avancent{" "}
                <span className="text-violet-300">ensemble.</span>
              </h1>
              <p className="mt-6 max-w-lg text-lg leading-relaxed text-slate-300">
                Organisez vos tâches, partagez les mises à jour et suivez
                l’avancement de vos projets dans un espace commun.
              </p>
              <a
                href="#demo"
                className="mt-8 inline-flex rounded-xl bg-violet-600 px-6 py-3 font-semibold transition hover:bg-violet-500"
              >
                Tester la démo <span aria-hidden="true" className="ml-3">↗</span>
              </a>
            </div>

            <section
              id="demo"
              aria-labelledby="demo-title"
              className="min-w-0 scroll-mt-20 md:scroll-mt-6 overflow-hidden rounded-3xl border border-violet-300/40 bg-slate-100 shadow-2xl shadow-violet-950/60"
            >
              <div className="flex items-center justify-between gap-3 bg-[#1b1d39] px-5 py-4">
                <h2 id="demo-title" className="font-semibold">Refonte digitale</h2>
                <span className="text-sm text-violet-200">Démo Kanban</span>
              </div>

              <div className="p-4 text-slate-950 sm:p-5">
                <div className="mb-2 flex justify-between text-sm">
                  <span>Progression du projet</span>
                  <strong>{progress} %</strong>
                </div>
                <progress
                  max={100}
                  value={progress}
                  aria-label="Progression du projet"
                  className="mb-5 h-2 w-full accent-violet-600"
                />

                <div className="grid gap-3 sm:grid-cols-3">
                  {columns.map((column, index) => {
                    const cards = tasks.filter((task) => task.status === column.id);
                    const nextColumn = columns[(index + 1) % columns.length];

                    return (
                      <section
                        key={column.id}
                        className="min-h-24 min-w-0 rounded-xl bg-slate-200/80 p-3 sm:min-h-52"
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={(event) => {
                          event.preventDefault();
                          const id = Number(event.dataTransfer.getData("text/plain"));
                          moveTask(id, column.id);
                        }}
                      >
                        <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                          <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${column.dot}`} />
                          {column.label}
                          <span className="ml-auto text-slate-600">{cards.length}</span>
                        </h3>

                        {cards.map((task) => (
                          <article
                            key={task.id}
                            draggable
                            onDragStart={(event) => {
                              event.dataTransfer.setData("text/plain", String(task.id));
                              event.dataTransfer.effectAllowed = "move";
                            }}
                            className="mb-2 cursor-grab rounded-lg bg-white p-3 shadow-sm"
                          >
                            <p className="break-words text-xs font-semibold text-violet-700">
                              {task.category}
                            </p>
                            <h4 className="my-2 break-words text-sm font-semibold">{task.title}</h4>
                            <div className="flex items-center justify-between gap-2">
                              <span className="rounded-full bg-violet-100 px-2 py-1 text-xs text-violet-800">
                                {task.owner}
                              </span>
                              <button
                                type="button"
                                aria-label={`Déplacer ${task.title} vers ${nextColumn.label}`}
                                onClick={() => moveTask(task.id, nextColumn.id)}
                                className="rounded-md bg-slate-100 px-2 py-1 text-violet-700 hover:bg-violet-100"
                              >
                                →
                              </button>
                            </div>
                          </article>
                        ))}
                      </section>
                    );
                  })}
                </div>

                <p className="mt-3 text-xs text-slate-600">
                  Glissez une carte ou utilisez sa flèche pour la déplacer.
                </p>

                <div className="mt-4 rounded-xl bg-white p-4">
                  <h3 className="text-sm font-bold">Fil d’activité</h3>
                  <ul aria-live="polite" className="my-3 max-h-24 space-y-1 overflow-auto break-words text-sm text-slate-600">
                    {updates.map((update, index) => (
                      <li key={updates.length - index}>{update}</li>
                    ))}
                  </ul>
                  <form onSubmit={publishUpdate} className="flex flex-wrap gap-2">
                    <input
                      aria-label="Votre mise à jour"
                      placeholder="Partager une mise à jour…"
                      maxLength={160}
                      required
                      value={message}
                      onChange={(event) => setMessage(event.target.value)}
                      className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-500"
                    >
                      Publier
                    </button>
                  </form>
                </div>
              </div>
            </section>
          </div>
        </section>

        <section id="fonctionnalites" className="mx-auto max-w-7xl scroll-mt-20 md:scroll-mt-6 px-6 py-16 sm:py-24">
          <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            De la planification à la livraison
          </h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(([title, description]) => (
              <article
                key={title}
                className="rounded-2xl border border-slate-200 bg-white p-6 transition hover:border-violet-300 hover:shadow-md"
              >
                <h3 className="text-lg font-bold">{title}</h3>
                <p className="mt-2 leading-relaxed text-slate-600">{description}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="faq" className="scroll-mt-20 border-t md:scroll-mt-6 border-slate-200 bg-white px-6 py-16">
          <div className="mx-auto max-w-3xl">
            <h2 className="mb-7 text-3xl font-extrabold tracking-tight">Questions fréquentes</h2>
            {questions.map(([question, answer]) => (
              <details key={question} className="mb-3 rounded-xl border border-slate-200 p-4">
                <summary className="cursor-pointer font-semibold">{question}</summary>
                <p className="mt-3 leading-relaxed text-slate-600">{answer}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className="bg-[#101126] text-slate-300 md:col-start-2">
        <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-4 px-6 py-7 text-sm">
          <p>© 2026 ProjectPilot · Prototype de plateforme collaborative</p>
          <a href="#accueil" className="hover:text-white">Retour en haut ↑</a>
        </div>
      </footer>
    </div>
  );
}
