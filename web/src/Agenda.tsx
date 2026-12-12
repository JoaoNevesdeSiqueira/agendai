import { useState, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CalendarDays,
  CalendarCheck2,
  RefreshCw,
  Clock3,
  UserRound,
} from "lucide-react";
import {
  addDays,
  businessDate,
  cleanName,
  clockTime,
  dateLabel,
  money,
  ApiError,
} from "./api";
import { errorText, shortDate, type PanelProps } from "./staff-api";

const labels = {
  scheduled: "Agendado",
  confirmed: "Confirmado",
  completed: "Concluído",
  no_show: "Falta",
  cancelled: "Cancelado",
};
const changes = {
  confirmed: "Confirmar presença",
  completed: "Concluir atendimento",
  no_show: "Registrar falta",
  cancelled: "Cancelar reserva",
};
type Target = keyof typeof changes;
type Visit = {
  id: number;
  professional: string;
  customer: string | null;
  service: string;
  startsAt: string;
  endsAt: string;
  bookedPrice: number;
  status: keyof typeof labels;
};
type Schedule = {
  from: string;
  to: string;
  cancellationNoticeMinutes: number;
  visits: Visit[];
};
function options(v: Visit, notice: number) {
  const targets: Target[] = [];
  const start = Date.parse(v.startsAt),
    now = Date.now();
  if (v.status === "scheduled" && now < start) targets.push("confirmed");
  if (v.status === "confirmed" && now >= Date.parse(v.endsAt))
    targets.push("completed");
  if (v.status === "confirmed" || v.status === "scheduled") {
    if (now >= start) targets.push("no_show");
    if (now <= start - notice * 60000) targets.push("cancelled");
  }
  return targets;
}
export function Agenda({
  today,
  api,
  owner,
  zone,
  initial,
}: PanelProps & { owner: boolean; initial?: string }) {
  const [date, setDate] = useState<string>(
      import.meta.env.MODE === "pages" && initial ? initial : today,
    ),
    [week, setWeek] = useState(false),
    [open, setOpen] = useState<number>(),
    [pending, setPending] = useState<{ visit: Visit; target: Target }>(),
    [busy, setBusy] = useState(false),
    [feedback, setFeedback] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const { data, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["agenda", date, week],
    queryFn: () =>
      api<Schedule>("/staff/agenda?date=" + date + "&week=" + week),
    refetchInterval: 60000,
  });
  const dates = Array.from({ length: week ? 7 : 1 }, (_, i) =>
    addDays(data?.from ?? date, i),
  );
  function move(value: string, weekly = week) {
    if (!value || value.length !== 10) return;
    setOpen(undefined);
    setDate(value);
    setWeek(weekly);
    setFeedback("");
  }
  async function change() {
    if (!pending || busy) return;
    setBusy(true);
    const { visit, target } = pending;
    const cancel = target === "cancelled";
    try {
      await api(
        "/appointments/" + visit.id + (cancel ? "/cancel" : "/status"),
        cancel ? "POST" : "PATCH",
        cancel ? undefined : { status: target },
      );
      setFeedback("Reserva #" + visit.id + " · " + labels[target]);
    } catch (e) {
      setFeedback(
        e instanceof ApiError && e.status === 409
          ? "Essa alteração não está mais disponível. Confira o horário e a situação da reserva."
          : errorText(e),
      );
    } finally {
      await refetch();
      setOpen(undefined);
      setBusy(false);
      dialog.current?.close();
    }
  }
  const total =
    data?.visits.filter((v) => v.status !== "cancelled").length ?? 0;
  const completed =
    data?.visits.filter((v) => v.status === "completed").length ?? 0;
  return (
    <>
      <div className="panelTitle">
        <h1>{owner ? "Agenda da equipe" : "Minha agenda"}</h1>
        <div className="switcher">
          {["Dia", "Semana"].map((v, i) => (
            <button
              key={v}
              aria-pressed={week === !!i}
              onClick={() => move(date, !!i)}
            >
              {v}
            </button>
          ))}
        </div>
      </div>
      <section className="paper diary" aria-label="Agenda">
        <div className="calendarBar">
          <div className="dateNav">
            <button
              aria-label="Período anterior"
              onClick={() => move(addDays(date, week ? -7 : -1))}
            >
              <ChevronLeft />
            </button>
            <strong>
              {week && data
                ? shortDate(data.from) +
                  " – " +
                  shortDate(data.to) +
                  " · " +
                  data.to.slice(0, 4)
                : dateLabel(date, {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                  })}
            </strong>
            <button
              aria-label="Próximo período"
              onClick={() => move(addDays(date, week ? 7 : 1))}
            >
              <ChevronRight />
            </button>
          </div>
          <div className="dateTools">
            <button onClick={() => move(today)}>Hoje</button>
            <input
              type="date"
              aria-label="Data da agenda"
              value={date}
              min="0001-01-01"
              max="9999-12-31"
              onChange={(e) => move(e.target.value)}
            />
            <button
              aria-label="Atualizar agenda"
              disabled={isFetching}
              onClick={() => void refetch()}
            >
              <RefreshCw size={16} />
            </button>
          </div>
        </div>
        {feedback && (
          <p className="notice" role="status">
            {feedback}
          </p>
        )}
        {isError ? (
          <p className="notice" role="alert">
            {errorText(error)}{" "}
            <button onClick={() => void refetch()}>Tentar novamente</button>
          </p>
        ) : !data ? (
          <p className="quiet" role="status">
            Carregando agenda…
          </p>
        ) : (
          <>
            {week && (
              <div className="weekStrip">
                {dates.map((d) => (
                  <button
                    key={d}
                    aria-label={"Abrir dia " + shortDate(d)}
                    aria-current={today === d ? "date" : undefined}
                    onClick={() => move(d, false)}
                  >
                    <span>
                      {dateLabel(d, { weekday: "short" }).replace(".", "")}
                    </span>
                    <b>{d.slice(-2)}</b>
                    <small>
                      {
                        data.visits.filter(
                          (v) =>
                            businessDate(new Date(v.startsAt), zone) === d &&
                            v.status !== "cancelled",
                        ).length
                      }
                    </small>
                  </button>
                ))}
              </div>
            )}
            <div className="visitHeading">
              <CalendarDays size={18} />
              <b>
                {total} {total === 1 ? "reserva" : "reservas"}{" "}
                {week ? "na semana" : "no dia"}
              </b>
              <span>
                {completed} {completed === 1 ? "concluída" : "concluídas"}
              </span>
            </div>
            {!data.visits.length && (
              <div className="blank">
                <CalendarCheck2 size={36} />
                <h2>Agenda livre</h2>
                <p>Nenhuma reserva neste período.</p>
              </div>
            )}
            {dates.map((day) => {
              const visits = data.visits.filter(
                (v) => businessDate(new Date(v.startsAt), zone) === day,
              );
              if (!visits.length) return null;
              return (
                <section key={day}>
                  {week && (
                    <h3 className="dayTitle">
                      {dateLabel(day, {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                      })}
                    </h3>
                  )}
                  {visits.map((v) => {
                    const choices = options(v, data.cancellationNoticeMinutes);
                    return (
                      <article key={v.id} className="visit">
                        <button
                          className="visitRow"
                          aria-expanded={open === v.id}
                          onClick={() =>
                            setOpen(open === v.id ? undefined : v.id)
                          }
                        >
                          <span className="visitTime">
                            <b>{clockTime(v.startsAt, zone)}</b>
                            <small>{clockTime(v.endsAt, zone)}</small>
                          </span>
                          <span className="visitName">
                            <b>{v.service}</b>
                            <small>
                              #{v.id} · {v.customer || "Cliente"}
                            </small>
                          </span>
                          {owner && (
                            <span className="visitPro">
                              <UserRound size={15} />
                              {cleanName(v.professional)}
                            </span>
                          )}
                          <span className={"pill " + v.status}>
                            {labels[v.status]}
                          </span>
                          <b className="visitPrice">{money(v.bookedPrice)}</b>
                          <ChevronDown size={17} />
                        </button>
                        {open === v.id && (
                          <div className="visitDetail">
                            <p>
                              <Clock3 size={15} />
                              {(Date.parse(v.endsAt) - Date.parse(v.startsAt)) /
                                60000}{" "}
                              min · {cleanName(v.professional)} ·{" "}
                              {money(v.bookedPrice)}
                            </p>
                            {choices.map((target) => (
                              <button
                                className="secondary"
                                key={target}
                                onClick={() => {
                                  setPending({ visit: v, target });
                                  dialog.current?.showModal();
                                }}
                              >
                                {changes[target]}
                              </button>
                            ))}
                            {!choices.length && (
                              <span>Sem ações disponíveis.</span>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </section>
              );
            })}
          </>
        )}
      </section>
      <dialog
        ref={dialog}
        aria-labelledby="actionTitle"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        {pending && (
          <>
            <h2 id="actionTitle">{changes[pending.target]}?</h2>
            <p>
              Reserva #{pending.visit.id} · {pending.visit.service} ·{" "}
              {clockTime(pending.visit.startsAt, zone)}
            </p>
            <button
              className="secondary"
              disabled={busy}
              onClick={() => dialog.current?.close()}
            >
              Voltar
            </button>
            <button
              className="primary"
              disabled={busy}
              onClick={() => void change()}
            >
              {busy ? "Salvando…" : "Confirmar alteração"}
            </button>
          </>
        )}
      </dialog>
    </>
  );
}
