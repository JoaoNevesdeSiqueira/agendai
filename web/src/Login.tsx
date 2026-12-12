import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowRight, UserRound } from "lucide-react";
import { ApiError, post, type Session } from "./api";
const schema = z.object({
  email: z.email("Digite um e-mail válido."),
  password: z.string().min(1, "Digite sua senha."),
});
type Credentials = z.infer<typeof schema>;
export function Login({
  demo,
  onLogin,
}: {
  demo: boolean;
  onLogin: (s: Session) => void;
}) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Credentials>({ resolver: zodResolver(schema) });
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function login(data: Credentials) {
    setError("");
    setBusy(true);
    try {
      const session = await post<Session>("/api/auth/login", data);
      if (session.role !== "customer") {
        setError("Entre com uma conta de cliente para reservar.");
        return;
      }
      onLogin(session);
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 401
          ? "Confira o e-mail e a senha."
          : "Não foi possível entrar. Tente novamente.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="login">
      <h3>Entre para reservar</h3>
      {demo && (
        <button
          className="demoLogin"
          disabled={busy}
          onClick={() =>
            void login({
              email: "cliente@agendai.example",
              password: "DemoAgenda2026!",
            })
          }
        >
          <UserRound size={17} /> Usar conta de demonstração{" "}
          <ArrowRight size={16} />
        </button>
      )}
      <form onSubmit={handleSubmit(login)} noValidate>
        <label>
          E-mail
          <input
            autoComplete="username"
            type="email"
            {...register("email")}
            aria-invalid={!!errors.email}
          />
        </label>
        {errors.email && <p role="alert">{errors.email.message}</p>}
        <label>
          Senha
          <input
            autoComplete="current-password"
            type="password"
            {...register("password")}
            aria-invalid={!!errors.password}
          />
        </label>
        {errors.password && <p role="alert">{errors.password.message}</p>}
        <button className="secondary" disabled={busy}>
          {busy ? "Entrando…" : "Entrar"}
        </button>
      </form>
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
