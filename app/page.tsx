"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { getSupabase } from "./supabase";
import PersonalBoard from "./personal-board";

const columns = [
  { id: "todo", label: "À faire", dot: "bg-slate-400", card: "border-slate-200 bg-slate-50" },
  { id: "doing", label: "En cours", dot: "bg-violet-500", card: "border-violet-400 bg-violet-100" },
  { id: "done", label: "Terminé", dot: "bg-emerald-500", card: "border-emerald-300 bg-emerald-50" },
] as const;

type Status = (typeof columns)[number]["id"];

type DemoTask = {
  id: number;
  title: string;
  category: string;
  owner: string;
  status: Status;
};

const initialTasks: DemoTask[] = [
  { id: 1, title: "Maquettes UI/UX", category: "Design", owner: "AM", status: "todo" },
  { id: 2, title: "Rédiger les contenus", category: "Contenu", owner: "SK", status: "todo" },
  { id: 3, title: "Intégration front-end", category: "Développement", owner: "JD", status: "doing" },
  { id: 4, title: "Cadrage du projet", category: "Validation", owner: "AM", status: "done" },
];

const features = [
  ["Tableaux Kanban", "Visualisez les tâches, définissez les priorités et suivez leur progression.", "M3 4h18v16H3z M9 4v16 M15 4v16 M5.5 8h1 M11.5 8h1 M17.5 8h1"],
  ["Communication d’équipe", "Partagez les mises à jour au même endroit que les tâches.", "M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-5 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z M7 9h10 M7 13h6"],
  ["Suivi de l’avancement", "Repérez les blocages et voyez ce qui reste à faire.", "M4 4v16h16 M8 15l4-4 3 2 5-6 M16 7h4v4"],
  ["Validation des livrables", "Gardez une trace des tâches terminées et des livrables validés.", "M7 3h7l4 4v14H6V3z M14 3v5h4 M9 14l2 2 4-4"],
  ["Responsabilités claires", "Identifiez qui est responsable de chaque action.", "M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M14 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z M18 10l2 2 3-4"],
  ["Gestion des échéances", "Planifiez les prochaines étapes et repérez les retards.", "M4 6h16v14H4z M8 3v5 M16 3v5 M4 10h16 M9 15l2 2 4-4"],
];

const sectionLinks = [
  { href: "#accueil", label: "Accueil" },
  { href: "#fonctionnalites", label: "Fonctionnalités" },
  { href: "#demo", label: "Démo Kanban" },
  { href: "#a-propos", label: "Qui sommes-nous ?" },
  { href: "#faq", label: "FAQ" },
] as const;

const questions = [
  ["Qu’est-ce que ProjectPilot ?", "ProjectPilot est un prototype de plateforme collaborative pour organiser les tâches et suivre les projets en équipe."],
  ["Comment tester le tableau ?", "Ajoutez une tâche, puis choisissez un statut dans le menu « Déplacer vers… ». Vous pouvez aussi glisser une carte ou publier un message dans le fil d’activité."],
  ["Mes modifications sont-elles enregistrées ?", "La démo se réinitialise au rechargement. Dans votre espace connecté, vos tâches et votre fil d’activité sont sauvegardés."],
];

const helpItems = [
  ["Comment créer et planifier une tâche ?", "Cliquez sur « Ajouter une tâche », donnez-lui un titre et définissez une échéance ou une priorité selon vos besoins."],
  ["Comment retrouver une tâche archivée ?", "Ouvrez « Voir les archives », puis cliquez sur « Restaurer » sur la tâche. Elle réapparaîtra dans sa colonne."],
  ["Pourquoi une tâche n’apparaît-elle pas ?", "Vérifiez la recherche, les filtres et les archives. En cas d’erreur de chargement, utilisez « Réessayer »."],
];

export default function Home() {
  const [tasks, setTasks] = useState(initialTasks);
  const [taskTitle, setTaskTitle] = useState("");
  const nextTaskId = useRef(Math.max(...initialTasks.map((task) => task.id)) + 1);
  const [updates, setUpdates] = useState<string[]>([]);
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [message, setMessage] = useState("");
  const [visibleStatus, setVisibleStatus] = useState<Status>("todo");
  const [feedback, setFeedback] = useState("");
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadBoard() {
      try {
        const { data: { session }, error } = await getSupabase().auth.getSession();
        if (error) throw error;
        if (!cancelled) setUser(session?.user ?? null);
      } catch (error) {
        if (!cancelled) setUser(null);
        console.error("Impossible de charger la session Supabase.", error);
      }
    }

    void loadBoard();

    return () => {
      cancelled = true;
    };
  }, []);

  const rawFirstName = user?.user_metadata.first_name;
  const firstName = typeof rawFirstName === "string" ? rawFirstName.trim() : "";
  const nameParts = [firstName, user?.user_metadata.last_name]
    .map((part) => (typeof part === "string" ? part.trim() : ""))
    .filter(Boolean);
  const profileName = nameParts.join(" ") || user?.email || "Mon compte";
  const initials = (nameParts.length ? nameParts : [profileName])
    .map((part) => Array.from(part)[0])
    .join("")
    .toLocaleUpperCase("fr");

  const done = tasks.filter((task) => task.status === "done").length;
  const progress = tasks.length ? Math.round((done / tasks.length) * 100) : 0;

  async function signOut() {
    setSigningOut(true);
    setSignOutError("");

    try {
      const { error } = await getSupabase().auth.signOut({ scope: "local" });
      if (error) throw error;
      window.location.reload();
    } catch (error) {
      console.error("Impossible de se déconnecter.", error);
      setSignOutError("La déconnexion a échoué. Réessayez.");
      setSigningOut(false);
    }
  }

  function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = taskTitle.trim();
    if (!title || user !== null) return;

    const id = nextTaskId.current++;
    setTasks((current) => [...current, { id, title, category: "", owner: "", status: "todo" }]);
    setTaskTitle("");
    setVisibleStatus("todo");
    setFeedback(`« ${title} » ajoutée dans « À faire ».`);
  }

  function removeTask(task: DemoTask) {
    if (user !== null) return;

    setTasks((current) => current.filter((item) => item.id !== task.id));
    setFeedback(`« ${task.title} » retirée du tableau.`);
  }

  function moveTask(id: number, status: Status) {
    if (user !== null) return;

    const task = tasks.find((item) => item.id === id);
    const destination = columns.find((column) => column.id === status);
    if (!task || !destination || task.status === status) return;

    setTasks((current) => current.map((item) => (item.id === id ? { ...item, status } : item)));
    setUpdates((current) => [`${task.title} → ${destination.label}`, ...current].slice(0, 50));
    setVisibleStatus(status);
    setFeedback(`« ${task.title} » déplacée dans « ${destination.label} ».`);
  }

  function publishUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = message.trim();
    if (!text || user !== null) return;

    setUpdates((current) => [text, ...current].slice(0, 50));
    setMessage("");
    setFeedback("Mise à jour publiée.");
  }

  return (
    <div
      id="accueil"
      className={`min-h-screen bg-slate-50 font-sans text-slate-950 ${
        !user && sidebarOpen
          ? "md:grid md:grid-cols-[12rem_minmax(0,1fr)] lg:grid-cols-[14rem_minmax(0,1fr)]"
          : ""
      }`}
    >
      <header className="border-b border-white/10 bg-[#101126] text-white md:col-span-2">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-6 py-5">
          <div className="flex flex-wrap items-center gap-3">
            {!user && (
              <button
                type="button"
                aria-expanded={sidebarOpen}
                aria-controls="project-sidebar"
                aria-label={sidebarOpen ? "Réduire le menu" : "Afficher le menu"}
                title={sidebarOpen ? "Réduire le menu" : "Afficher le menu"}
                onClick={() => setSidebarOpen((open) => !open)}
                className="hidden size-11 items-center justify-center rounded-lg border border-white/30 text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-violet-300 md:inline-flex"
              >
                <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>
            )}

            <a href="#accueil" className="text-2xl font-extrabold tracking-tight">
              Project<span className="text-violet-400">Pilot</span>
            </a>
          </div>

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
                <div className="absolute right-0 z-20 mt-2 min-w-full rounded-xl border border-slate-200 bg-white p-2 text-slate-950 shadow-lg">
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
                <a href="/login" className="rounded-lg border border-white/30 px-3 py-2 font-semibold text-white hover:bg-white/10">
                  Se connecter
                </a>
                <a href="/inscription" className="rounded-lg bg-violet-600 px-3 py-2 font-semibold text-white hover:bg-violet-500">
                  S’inscrire
                </a>
              </>
            ) : null}
          </div>
        </div>
      </header>

      {!user && (
        <aside
          id="project-sidebar"
          className={`sticky top-0 z-10 self-start border-b border-slate-200 bg-white md:static md:row-span-2 md:self-stretch md:border-b-0 md:border-r ${sidebarOpen ? "" : "md:hidden"}`}
        >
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
      )}

      {user ? (
        <main className="mx-auto w-full max-w-[100rem] min-w-0 px-4 py-6 sm:px-8 sm:py-9">
          <section aria-labelledby="welcome-title" className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 id="welcome-title" className="break-words text-3xl font-extrabold tracking-tight sm:text-4xl">
                {firstName ? `Hello, ${firstName} !` : "Hello !"}
              </h1>
              <p className="mt-2 text-slate-600">
                Retrouvez vos tâches, vos échéances et vos dernières mises à jour.
              </p>
            </div>
            <a
              href="#aide"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-violet-800 hover:border-violet-400 focus-visible:outline-2 focus-visible:outline-violet-700"
            >
              <span aria-hidden="true" className="grid size-5 place-items-center rounded-full bg-violet-100">?</span>
              Aide
            </a>
          </section>

          <section
            id="demo"
            aria-labelledby="workspace-title"
            className="min-w-0 scroll-mt-6 rounded-2xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="border-b border-slate-200 px-4 py-4 sm:px-6">
              <h2 id="workspace-title" className="text-xl font-bold">Mon tableau</h2>
            </div>
            <PersonalBoard key={user.id} userId={user.id} />
          </section>

          <section
            id="aide"
            aria-labelledby="help-title"
            className="mt-8 scroll-mt-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
          >
            <h2 id="help-title" className="text-xl font-bold">Aide et prise en main</h2>
            <div className="mt-4 divide-y divide-slate-200">
              {helpItems.map(([question, answer]) => (
                <details key={question} className="py-3">
                  <summary className="cursor-pointer font-semibold">{question}</summary>
                  <p className="mt-2 text-sm leading-relaxed text-slate-700">{answer}</p>
                </details>
              ))}
            </div>
            <a href="#demo" className="mt-4 inline-block rounded text-sm font-semibold text-violet-800 hover:underline focus-visible:outline-2 focus-visible:outline-violet-700">
              Retour au tableau ↑
            </a>
          </section>
        </main>
      ) : (
        <main className="min-w-0 md:col-start-2">
          <section className="bg-[radial-gradient(ellipse_at_top_right,#392464,#101126_65%)] text-white">
            <div className="mx-auto grid max-w-7xl items-center gap-12 px-6 py-16 xl:grid-cols-[0.85fr_1.15fr] lg:py-24">
              <div>
                <h1 className="text-5xl font-extrabold leading-tight tracking-tight sm:text-6xl">
                  Vos projets avancent{" "}
                  <span className="text-violet-300">ensemble.</span>
                </h1>
                <p className="mt-6 max-w-lg text-lg leading-relaxed text-slate-300">
                  Répartissez les tâches, suivez les échéances et voyez où en est votre équipe.
                </p>
                <a
                  href="#demo"
                  className="group mt-8 inline-flex items-center rounded-xl bg-violet-600 px-6 py-3 font-semibold text-white transition-[background-color,box-shadow] duration-300 hover:bg-violet-500 hover:shadow-[0_0_28px_#a78bfa99] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-300 motion-reduce:transition-none"
                >
                  Tester la démo
                  <span aria-hidden="true" className="ml-3 motion-safe:transition-transform motion-safe:group-hover:translate-y-1">↓</span>
                </a>
              </div>

              <section
                id="demo"
                aria-labelledby="demo-title"
                className="min-w-0 scroll-mt-20 overflow-hidden rounded-3xl border border-violet-300/40 bg-slate-100 shadow-2xl shadow-violet-950/60 md:scroll-mt-6"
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
                  <progress max={100} value={progress} aria-label="Progression du projet" className="mb-5 h-2 w-full accent-violet-600" />

                  <p className="mb-3 text-sm text-slate-700">
                    Ajoutez une tâche ou changez son statut pour essayer le tableau sans inscription.
                  </p>

                  {user === null && (
                    <form onSubmit={addTask} className="mb-4 rounded-xl border border-violet-200 bg-white p-3">
                      <label htmlFor="demo-task-title" className="mb-2 block text-sm font-semibold">Nouvelle tâche</label>
                      <div className="flex flex-wrap gap-2">
                        <input
                          id="demo-task-title"
                          required
                          maxLength={80}
                          value={taskTitle}
                          onChange={(event) => setTaskTitle(event.target.value)}
                          placeholder="Ex. Préparer la présentation"
                          className="min-h-11 min-w-0 flex-1 basis-36 rounded-lg border border-slate-300 px-3 text-sm"
                        />
                        <button
                          type="submit"
                          disabled={!taskTitle.trim()}
                          className="min-h-11 rounded-lg bg-violet-700 px-3 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-50"
                        >
                          Ajouter
                        </button>
                      </div>
                    </form>
                  )}

                  <div role="group" aria-label="Statut des tâches affichées" className="mb-3 grid grid-cols-3 gap-1 rounded-xl bg-slate-200 p-1 sm:hidden">
                    {columns.map((column) => (
                      <button
                        key={column.id}
                        type="button"
                        aria-pressed={visibleStatus === column.id}
                        onClick={() => setVisibleStatus(column.id)}
                        className="min-h-11 rounded-lg px-1 text-xs font-semibold text-slate-800 aria-pressed:bg-white aria-pressed:text-violet-800"
                      >
                        {column.label} ({tasks.filter((task) => task.status === column.id).length})
                      </button>
                    ))}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    {columns.map((column) => {
                      const cards = tasks.filter((task) => task.status === column.id);

                      return (
                        <section
                          key={column.id}
                          aria-label={column.label}
                          className={`min-h-24 min-w-0 rounded-xl bg-slate-200/80 p-3 sm:block sm:min-h-52 ${visibleStatus === column.id ? "" : "hidden"}`}
                          onDragOver={(event) => event.preventDefault()}
                          onDrop={(event) => {
                            event.preventDefault();
                            moveTask(Number(event.dataTransfer.getData("text/plain")), column.id);
                          }}
                        >
                          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                            <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${column.dot}`} />
                            {column.label}
                            <span className="ml-auto text-slate-600">{cards.length}</span>
                          </h3>

                          {cards.length === 0 && <p className="text-sm text-slate-700">Aucune tâche</p>}

                          {cards.map((task) => (
                            <article
                              key={task.id}
                              draggable={user === null}
                              onDragStart={(event) => {
                                event.dataTransfer.setData("text/plain", String(task.id));
                                event.dataTransfer.effectAllowed = "move";
                              }}
                              className={`mb-2 cursor-grab rounded-lg border p-3 shadow-sm ${column.card}`}
                            >
                              {task.category && (
                                <p className="break-words text-xs font-semibold text-violet-700">{task.category}</p>
                              )}
                              <h4 className="my-2 break-words text-sm font-semibold">{task.title}</h4>
                              {task.owner && (
                                <span className="inline-block rounded-full bg-violet-100 px-2 py-1 text-xs text-violet-800">{task.owner}</span>
                              )}
                              <select
                                aria-label={`Déplacer « ${task.title} » vers un autre statut`}
                                value=""
                                disabled={user !== null}
                                onChange={(event) => moveTask(task.id, event.target.value as Status)}
                                className="mt-2 min-h-11 w-full rounded-md border border-slate-300 bg-white px-1 text-xs font-semibold text-violet-800"
                              >
                                <option value="" disabled>Déplacer vers…</option>
                                {columns.filter((destination) => destination.id !== column.id).map((destination) => (
                                  <option key={destination.id} value={destination.id}>{destination.label}</option>
                                ))}
                              </select>
                              {user === null && (
                                <button
                                  type="button"
                                  onClick={() => removeTask(task)}
                                  aria-label={`Retirer « ${task.title} »`}
                                  className="mt-1 min-h-11 rounded-md px-2 text-xs font-semibold text-slate-700 hover:bg-red-50 hover:text-red-800"
                                >
                                  Retirer
                                </button>
                              )}
                            </article>
                          ))}
                        </section>
                      );
                    })}
                  </div>

                  <p role="status" className="mt-3 min-h-5 text-sm font-medium text-violet-800">{feedback}</p>

                  <div className="mt-4 rounded-xl bg-white p-4">
                    <h3 className="text-sm font-bold">Fil d’activité</h3>
                    <ul className="my-3 max-h-24 space-y-1 overflow-auto break-words text-sm text-slate-600">
                      {updates.map((update, index) => <li key={updates.length - index}>{update}</li>)}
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
                        disabled={user !== null || !message.trim()}
                        className="rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                      >
                        Publier
                      </button>
                    </form>
                  </div>
                </div>
              </section>
            </div>
          </section>

          <section id="fonctionnalites" className="mx-auto max-w-7xl scroll-mt-20 px-6 py-16 sm:py-24 md:scroll-mt-6">
            <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
              De la planification à la livraison
            </h2>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {features.map(([title, description, iconPath]) => (
                <article key={title} className="rounded-2xl border border-slate-200 bg-white p-6 transition hover:border-violet-300 hover:shadow-md">
                  <span className="mb-4 grid size-11 place-items-center rounded-xl bg-violet-100 text-violet-800">
                    <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                      <path d={iconPath} />
                    </svg>
                  </span>
                  <h3 className="text-lg font-bold">{title}</h3>
                  <p className="mt-2 leading-relaxed text-slate-600">{description}</p>
                </article>
              ))}
            </div>
          </section>

          <section id="a-propos" aria-labelledby="a-propos-title" className="scroll-mt-20 border-t border-violet-100 bg-violet-50 px-6 py-16 sm:py-20 md:scroll-mt-6">
            <div className="mx-auto grid max-w-7xl items-center gap-8 lg:grid-cols-2 lg:gap-14">
              <div>
                <h2 id="a-propos-title" className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                  Qui sommes-nous ?
                </h2>
                <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate-700">
                  ProjectPilot est un prototype né d’un constat simple. Quand les tâches
                  sont dans un tableau, les décisions dans les messages et les mises à
                  jour dans les e-mails, il devient difficile de savoir où en est le projet.
                </p>
                <p className="mt-4 max-w-xl leading-relaxed text-slate-700">
                  Nous avons imaginé un espace où l’équipe peut voir qui s’occupe de
                  chaque tâche, partager les nouvelles du projet et repérer ce qui reste
                  à faire.
                </p>
              </div>
              <div className="rounded-3xl bg-[#1b1d39] p-7 text-white shadow-xl shadow-violet-950/15 sm:p-9">
                <h3 className="text-2xl font-bold tracking-tight">Un point d’équipe en quelques minutes</h3>
                <p className="mt-3 leading-relaxed text-violet-100">
                  Avant une réunion, chacun met à jour ses cartes. Pendant le point,
                  l’équipe voit ce qui avance et peut discuter des tâches qui demandent
                  une décision.
                </p>
                <a href="#demo" className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 font-semibold text-white hover:bg-violet-500">
                  Essayer le tableau <span aria-hidden="true">↑</span>
                </a>
              </div>
            </div>
          </section>

          <section id="faq" className="scroll-mt-20 border-t border-slate-200 bg-white px-6 py-16 md:scroll-mt-6">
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
      )}

      <footer className="bg-[#101126] text-slate-300 md:col-start-2">
        <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-4 px-6 py-7 text-sm">
          <p>© 2026 ProjectPilot · Prototype de plateforme collaborative</p>
          <a href="#accueil" className="hover:text-white">Retour en haut ↑</a>
        </div>
      </footer>
    </div>
  );
}