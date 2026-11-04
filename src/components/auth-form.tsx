"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

import { authClient } from "@/lib/auth/client";

type Props = {
  mode: "sign-in" | "sign-up";
};

export function AuthForm({ mode }: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const isSignUp = mode === "sign-up";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");

    const formData = new FormData(event.currentTarget);
    const name = String(formData.get("name") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");

    try {
      const result = isSignUp
        ? await authClient.signUp.email({ name, email, password })
        : await authClient.signIn.email({ email, password });

      if (result.error) {
        setError(result.error.message || "No se pudo completar la solicitud.");
        return;
      }

      router.replace("/dashboard");
      router.refresh();
    } catch {
      setError("Ocurrió un error de conexión. Intenta nuevamente.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="form-card space-y-4" onSubmit={handleSubmit}>
      {isSignUp && (
        <div>
          <label className="field-label" htmlFor="name">Tu nombre</label>
          <input
            className="field-control"
            id="name"
            name="name"
            autoComplete="name"
            maxLength={100}
            required
          />
        </div>
      )}
      <div>
        <label className="field-label" htmlFor="email">Correo electrónico</label>
        <input
          className="field-control"
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
        />
      </div>
      <div>
        <label className="field-label" htmlFor="password">Contraseña</label>
        <input
          className="field-control"
          id="password"
          name="password"
          type="password"
          autoComplete={isSignUp ? "new-password" : "current-password"}
          minLength={8}
          required
        />
        {isSignUp && <p className="mt-1.5 text-xs text-muted">Usa al menos 8 caracteres.</p>}
      </div>
      {error && <p className="error-message" role="alert">{error}</p>}
      <button className="button button-primary min-h-12 w-full justify-center" disabled={pending}>
        {pending ? "Procesando…" : isSignUp ? "Crear cuenta" : "Iniciar sesión"}
      </button>
      <p className="text-center text-sm text-muted">
        {isSignUp ? "¿Ya tienes cuenta?" : "¿Aún no tienes cuenta?"}{" "}
        <Link
          className="font-semibold text-green underline-offset-4 hover:underline"
          href={isSignUp ? "/auth/sign-in" : "/auth/sign-up"}
        >
          {isSignUp ? "Inicia sesión" : "Regístrate"}
        </Link>
      </p>
    </form>
  );
}
