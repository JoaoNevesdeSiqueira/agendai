import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarRange, Clock3, Scissors, UserRoundPlus } from "lucide-react";
import { ApiError, cleanName } from "./api";
import { errorText, shortDate, type PanelProps } from "./staff-api";
type Item = { id: number; name: string };
type Config = {
  services: Item[];
  professionals: Item[];
  periods: {
    professionalId: number;
    weekday: number;
    opens: string;
    closes: string;
  }[];
  leaves: { professionalId: number; from: string; to: string }[];
};
const sections = [
  ["services", "Serviço", Scissors],
  ["professionals", "Profissional", UserRoundPlus],
  ["hours", "Expediente", Clock3],
  ["time-off", "Folga", CalendarRange],
] as const;
const days = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
function choices(items: Item[], field: string) {
  return (
    <fieldset>
      <legend>
        {field === "services"
          ? "Serviços oferecidos"
          : "Profissionais que atendem"}
      </legend>
      {items.map((i) => (
        <label className="check" key={i.id}>
          <input type="checkbox" name={field} value={i.id} />
          {cleanName(i.name)}
        </label>
      ))}
    </fieldset>
  );
}
export function Settings({ api, today }: PanelProps) {
  const [tab, setTab] = useState(0),
    [professionalId, setPro] = useState<number>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [success, setSuccess] = useState("");
  const [pause, setPause] = useState(false),
    [closed, setClosed] = useState(false);
  const {
    data,
    isError,
    error: failure,
    refetch,
  } = useQuery({
    queryKey: ["settings"],
    queryFn: () => api<Config>("/staff/settings"),
  });
  const [path, label] = sections[tab];
  const id = professionalId ?? data?.professionals[0]?.id;
  const client = useQueryClient();
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setError("");
    setSuccess("");
    const form = e.currentTarget;
    const fields = new FormData(form);
    const list = (key: string) => fields.getAll(key).map(Number);
    const name = fields.get("name");
    let body;
    if (tab === 0 || tab === 1) {
      if (!list(tab === 0 ? "professionals" : "services").length) {
        setError("Selecione pelo menos uma opção.");
        return;
      }
      body =
        tab === 0
          ? {
              name,
              price: Number(fields.get("price")),
              minutes: Number(fields.get("minutes")),
              professionals: list("professionals"),
            }
          : {
              name,
              email: fields.get("email"),
              password: fields.get("password"),
              services: list("services"),
            };
    } else if (tab === 2) {
      if (!list("weekdays").length) {
        setError("Escolha pelo menos um dia da semana.");
        return;
      }
      const shifts = closed
        ? []
        : [
            {
              opens: fields.get("opens"),
              closes: pause ? fields.get("pause") : fields.get("closes"),
            },
          ];
      if (!closed && pause)
        shifts.push({
          opens: fields.get("resume"),
          closes: fields.get("closes"),
        });
      if (
        shifts.some((s) => String(s.opens) >= String(s.closes)) ||
        (shifts.length === 2 &&
          String(shifts[0].closes) >= String(shifts[1].opens))
      ) {
        setError("Confira a ordem dos horários e da pausa.");
        return;
      }
      body = { professionalId: id, weekdays: list("weekdays"), shifts };
    } else
      body = {
        professionalId: id,
        from: fields.get("from"),
        to: fields.get("to"),
      };
    setBusy(true);
    try {
      const created = await api<number | boolean>(
        "/staff/" + path,
        tab === 2 ? "PUT" : "POST",
        body,
      );
      if (tab === 1) setPro(Number(created));
      form.reset();
      setPause(false);
      setClosed(false);
      await client.invalidateQueries({ queryKey: ["settings"] });
      setSuccess(
        [
          "Serviço cadastrado.",
          "Profissional cadastrado. Defina o expediente para abrir horários.",
          "Expediente atualizado.",
          "Folga cadastrada.",
        ][tab],
      );
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 409
          ? tab === 1
            ? "Este e-mail já está cadastrado."
            : "Há uma reserva ou folga nesse intervalo. Confira a agenda antes de alterar."
          : errorText(err),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="panelTitle">
        <h1>Cadastros</h1>
      </div>
      {isError ? (
        <p role="alert">
          {errorText(failure)}{" "}
          <button onClick={() => void refetch()}>Tentar novamente</button>
        </p>
      ) : !data ? (
        <p role="status">Carregando cadastros…</p>
      ) : (
        <div className="settingsGrid">
          <aside>
            {sections.map(([key, title, Icon], i) => (
              <button
                key={key}
                disabled={busy}
                aria-pressed={tab === i}
                onClick={() => {
                  setTab(i);
                  setError("");
                  setSuccess("");
                  setPause(false);
                  setClosed(false);
                }}
              >
                <Icon size={18} />
                {title}
              </button>
            ))}
          </aside>
          <form className="paper" key={tab} onSubmit={save}>
            <h2>
              {
                [
                  "Novo serviço",
                  "Novo profissional",
                  "Expediente semanal",
                  "Nova folga",
                ][tab]
              }
            </h2>
            <fieldset disabled={busy} className="fields">
              {tab < 2 ? (
                <label>
                  Nome
                  <input name="name" required maxLength={100} />
                </label>
              ) : (
                <label>
                  Profissional
                  <select
                    value={id}
                    onChange={(e) => {
                      setPro(Number(e.target.value));
                      setError("");
                      setSuccess("");
                    }}
                  >
                    {data.professionals.map((p) => (
                      <option key={p.id} value={p.id}>
                        {cleanName(p.name)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {tab === 0 && (
                <>
                  <div className="pair">
                    <label>
                      Duração em minutos
                      <input
                        type="number"
                        name="minutes"
                        required
                        min={1}
                        max={1440}
                      />
                    </label>
                    <label>
                      Preço em reais
                      <input
                        type="number"
                        name="price"
                        min="0"
                        max="9999999999.99"
                        step="0.01"
                        required
                      />
                    </label>
                  </div>
                  {choices(data.professionals, "professionals")}
                </>
              )}
              {tab === 1 && (
                <>
                  <label>
                    E-mail de acesso
                    <input
                      name="email"
                      type="email"
                      autoComplete="off"
                      maxLength={254}
                      required
                    />
                  </label>
                  <label>
                    Senha de acesso
                    <input
                      name="password"
                      type="password"
                      autoComplete="new-password"
                      minLength={10}
                      maxLength={72}
                      required
                      placeholder="Pelo menos 10 caracteres"
                    />
                  </label>
                  {choices(data.services, "services")}
                </>
              )}
              {tab === 2 && (
                <>
                  <p className="quiet">
                    Os horários abaixo vão substituir o expediente nos dias
                    marcados.
                  </p>
                  <fieldset>
                    <legend>Dias da semana</legend>
                    {days.map((d, i) => (
                      <label key={d} className="check">
                        <input type="checkbox" name="weekdays" value={i + 1} />
                        {d}
                      </label>
                    ))}
                  </fieldset>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={closed}
                      onChange={(e) => setClosed(e.target.checked)}
                    />
                    Fechado nesses dias
                  </label>
                  {!closed && (
                    <>
                      <div className="pair">
                        <label>
                          Abertura
                          <input
                            name="opens"
                            type="time"
                            defaultValue="09:00"
                            required
                          />
                        </label>
                        <label>
                          Fechamento
                          <input
                            name="closes"
                            type="time"
                            defaultValue="18:00"
                            required
                          />
                        </label>
                      </div>
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={pause}
                          onChange={(e) => setPause(e.target.checked)}
                        />
                        Incluir pausa
                      </label>
                      {pause && (
                        <div className="pair">
                          <label>
                            Início da pausa
                            <input
                              type="time"
                              name="pause"
                              defaultValue="12:00"
                              required
                            />
                          </label>
                          <label>
                            Retorno
                            <input
                              type="time"
                              name="resume"
                              defaultValue="13:00"
                              required
                            />
                          </label>
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
              {tab === 3 && (
                <div className="pair">
                  <label>
                    Primeiro dia
                    <input type="date" min={today} name="from" required />
                  </label>
                  <label>
                    Último dia
                    <input type="date" min={today} name="to" required />
                  </label>
                </div>
              )}
              <button className="primary">
                {busy ? "Salvando…" : "Salvar " + label.toLowerCase()}
              </button>
            </fieldset>
            {error && (
              <p role="alert" className="notice">
                {error}
              </p>
            )}
            {success && (
              <p role="status" className="signed">
                {success}
              </p>
            )}
          </form>
          <section className="paper current">
            <h2>
              {tab === 0
                ? "Serviços"
                : tab === 1
                  ? "Equipe"
                  : "Expediente atual"}
            </h2>
            {tab < 2 ? (
              (tab === 0 ? data.services : data.professionals).map((i) => (
                <p key={i.id}>{cleanName(i.name)}</p>
              ))
            ) : (
              <>
                {days.map((d, i) => (
                  <p key={d}>
                    <b>{d}</b>
                    <span>
                      {data.periods
                        .filter(
                          (p) => p.professionalId === id && p.weekday === i + 1,
                        )
                        .map(
                          (p) =>
                            p.opens.slice(0, 5) + " – " + p.closes.slice(0, 5),
                        )
                        .join(" · ") || "Fechado"}
                    </span>
                  </p>
                ))}
                <h3>Folgas</h3>
                {data.leaves.some((l) => l.professionalId === id) ? (
                  data.leaves
                    .filter((l) => l.professionalId === id)
                    .map((l) => (
                      <p key={l.from}>
                        {shortDate(l.from)}/{l.from.slice(0, 4)} a{" "}
                        {shortDate(l.to)}/{l.to.slice(0, 4)}
                      </p>
                    ))
                ) : (
                  <p>Nenhuma folga prevista.</p>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </>
  );
}
