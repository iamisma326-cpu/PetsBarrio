"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

import { authClient } from "@/lib/auth/client";

type Props = {
  mode: "sign-in" | "sign-up";
};

/**
 * Traduce los errores de Neon Auth a algo que la persona entienda.
 *
 * Sin esto, un correo ya registrado muestra "Ocurrió un error de conexión",
 * que manda a revisar el wifi cuando el problema es otro. Los códigos vienen
 * de Better Auth.
 */
function mensajeDeError(codigo: string | undefined, porDefecto: string): string {
  switch (codigo) {
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
    case "USER_ALREADY_EXISTS":
      return "Ese correo ya tiene una cuenta. Inicia sesión en lugar de registrarte.";
    case "INVALID_EMAIL_OR_PASSWORD":
    case "INVALID_PASSWORD":
      return "Correo o contraseña incorrectos.";
    case "USER_NOT_FOUND":
      return "No existe una cuenta con ese correo.";
    case "PASSWORD_TOO_SHORT":
      return "La contraseña necesita al menos 8 caracteres.";
    case "INVALID_EMAIL":
      return "Escribe un correo válido.";
    case "TOO_MANY_REQUESTS":
      return "Demasiados intentos seguidos. Espera un momento.";
    default:
      return porDefecto;
  }
}

export function AuthForm({ mode }: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [profileToSave, setProfileToSave] = useState<{ givenNames: string; surnames: string } | null>(null);
  const isSignUp = mode === "sign-up";

  async function saveProfile(givenNames: string, surnames: string) {
    const response = await fetch("/api/profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ givenNames, surnames }),
    });

    if (!response.ok) {
      throw new Error("No se pudo guardar el perfil.");
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");

    const formData = new FormData(event.currentTarget);
    const givenNames = String(formData.get("givenNames") ?? "").trim();
    const surnames = String(formData.get("surnames") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");
    let accountCreated = false;

    try {
      const result = isSignUp
        ? await authClient.signUp.email({
            name: `${givenNames} ${surnames}`,
            email,
            password,
          })
        : await authClient.signIn.email({ email, password });

      if (result.error) {
        setError(
          mensajeDeError(
            result.error.code,
            result.error.message || "No se pudo completar la solicitud.",
          ),
        );
        return;
      }

      if (isSignUp) {
        accountCreated = true;
        await saveProfile(givenNames, surnames);
        setProfileToSave(null);
      }

      router.replace("/dashboard");
      router.refresh();
    } catch (cause) {
      if (accountCreated) {
        setProfileToSave({ givenNames, surnames });
        setError("Tu cuenta se creó, pero no pudimos guardar tus nombres y apellidos. Vuelve a intentarlo; no necesitas crear otra cuenta.");
      } else {
        // Algunos fallos de Better Auth llegan como excepción y no como
        // `result.error`. Se intenta leer el código antes de culpar a la red.
        const codigo =
          typeof cause === "object" && cause !== null && "code" in cause
            ? String((cause as { code?: unknown }).code)
            : undefined;
        setError(
          mensajeDeError(codigo, "Ocurrió un error de conexión. Intenta nuevamente."),
        );
      }
    } finally {
      setPending(false);
    }
  }

  async function handleRetryProfile() {
    if (!profileToSave) return;
    setPending(true);
    setError("");

    try {
      await saveProfile(profileToSave.givenNames, profileToSave.surnames);
      setProfileToSave(null);
      router.replace("/dashboard");
      router.refresh();
    } catch {
      setError("No pudimos guardar el perfil. Verifica tu conexión e inténtalo otra vez.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="form-card space-y-4" onSubmit={handleSubmit}>
      {isSignUp && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor="givenNames">Nombres</label>
            <input
              className="field-control"
              id="givenNames"
              name="givenNames"
              autoComplete="given-name"
              maxLength={120}
              placeholder="Ej. Ismael Carlos"
              required
            />
          </div>
          <div>
            <label className="field-label" htmlFor="surnames">Apellidos</label>
            <input
              className="field-control"
              id="surnames"
              name="surnames"
              autoComplete="family-name"
              maxLength={120}
              placeholder="Ej. Pérez García"
              required
            />
          </div>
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
      {profileToSave && (
        <button
          className="button button-secondary min-h-12 w-full justify-center"
          disabled={pending}
          onClick={handleRetryProfile}
          type="button"
        >
          {pending ? "Guardando…" : "Reintentar guardar nombres y apellidos"}
        </button>
      )}
      <button type="submit" className="button button-primary min-h-12 w-full justify-center" disabled={pending}>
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
