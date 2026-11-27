"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { getSupabase } from "./supabase";

export default function AuthForm({
  mode,
}: {
  mode: "login" | "inscription";
}) {
  const isRegister = mode === "inscription";
  const title = isRegister ? "Créer un compte" : "Se connecter";
  const [notice, setNotice] = useState("");

async function handleSubmit(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();

  const fields = new FormData(event.currentTarget);
  const email = String(fields.get("email") ?? "").trim();
  const password = String(fields.get("password") ?? "");

  setNotice(isRegister ? "Création du compte…" : "Connexion en cours…");

  try {
    const supabase = getSupabase();

    if (isRegister) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            first_name: String(fields.get("firstName") ?? "").trim(),
            last_name: String(fields.get("lastName") ?? "").trim(),
          },
        },
      });

      if (error) {
        setNotice(error.message);
        return;
      }

      if (data.session) {
        window.location.assign("/");
        return;
      }

      setNotice("Vérifie ta boîte mail pour confirmer ton inscription.");
      return;
    }

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setNotice(error.message);
      return;
    }

    window.location.assign("/");
  } catch (error) {
    setNotice(
      error instanceof Error ? error.message : "Une erreur est survenue.",
    );
  }
}

  return (
    <main className="grid min-h-screen place-items-center bg-[#101126] px-6 py-12">
      <section className="w-full max-w-md rounded-3xl bg-white p-8 text-slate-950">
        <Link href="/" className="text-sm font-semibold text-violet-700 hover:underline">
          ← Retour à ProjectPilot
        </Link>

        <h1 className="mt-6 text-3xl font-bold">{title}</h1>

        <form onSubmit={handleSubmit} className="mt-6 grid gap-4">
            {isRegister && (
  <>
    <label className="grid gap-2 text-sm font-medium">
      Prénom
      <input
        name="firstName"
        type="text"
        autoComplete="given-name"
        required
        className="rounded-lg border border-slate-300 px-3 py-2"
      />
    </label>

    <label className="grid gap-2 text-sm font-medium">
      Nom
      <input
        name="lastName"
        type="text"
        autoComplete="family-name"
        required
        className="rounded-lg border border-slate-300 px-3 py-2"
      />
    </label>
  </>
)}
          <label className="grid gap-2 text-sm font-medium">
            Adresse e-mail
            <input
              name="email"
              type="email"
              autoComplete="username"
              required
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>

          <label className="grid gap-2 text-sm font-medium">
            Mot de passe
            <input
              name="password"
              type="password"
              autoComplete={isRegister ? "new-password" : "current-password"}
              required
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>

          <button
            type="submit"
            className="rounded-lg bg-violet-600 px-4 py-3 font-semibold text-white hover:bg-violet-500"
          >
            {title}
          </button>

          {notice && <p role="status" className="text-sm text-slate-600">{notice}</p>}
        </form>

        <p className="mt-6 text-sm text-slate-600">
          {isRegister ? "Déjà un compte ? " : "Pas encore de compte ? "}
          <Link
            href={isRegister ? "/login" : "/inscription"}
            className="font-semibold text-violet-700 hover:underline"
          >
            {isRegister ? "Se connecter" : "S’inscrire"}
          </Link>
        </p>
      </section>
    </main>
  );
}