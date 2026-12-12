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
  staff = false,
  showcase = false,
}: {
  demo: boolean;
  onLogin: (s: Session) => void;
  staff?: boolean;
  showcase?: boolean;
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
      if (
        staff
          ? !["owner", "professional"].includes(session.role)
          : session.role !== "customer"
      ) {
        setError(
          staff
            ? "Entre com uma conta de profissional ou dono."
            : "Entre com uma conta de cliente para reservar.",
        );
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
      {showcase ? (
        <p className="notice">
          {import.meta.env.MODE === "pages"
            ? "Demonstração com dados fictícios. As reservas ficam apenas neste navegador."
            : "Demonstração pública com contas e reservas compartilhadas. Use apenas dados fictícios."}
        </p>
      ) : (
        <h3>{staff ? "Acessar com e-mail" : "Entre para reservar"}</h3>
      )}
      {demo && !staff && (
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
      {!showcase && (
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
      )}
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      {staff && demo && (
        <div className="tryStaff">
          <h3>Experimentar a demonstração</h3>
          {["Profissional", "Dono"].map((label, i) => (
            <button
              key={label}
              type="button"
              className="demoLogin"
              disabled={busy}
              onClick={() =>
                void login({
                  email: (i ? "dono" : "alex") + "@agendai.example",
                  password: "DemoAgenda2026!",
                })
              }
            >
              <UserRound size={17} />
              {label}
              <ArrowRight size={16} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
