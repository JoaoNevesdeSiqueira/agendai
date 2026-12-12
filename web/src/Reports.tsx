import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  Wallet,
  CalendarCheck2,
  UserRoundX,
  BarChart3,
  Scissors,
} from "lucide-react";
import { addDays, dateLabel, money } from "./api";
import { errorText, shortDate, type PanelProps } from "./staff-api";

type Day = { date: string; revenue: number };
type Report = {
  revenue: number;
  completed: number;
  absent: number;
  absenceRate: number;
  days: Day[];
  services: {
    serviceId: number;
    name: string;
    count: number;
    revenue: number;
  }[];
};

function RevenueChart({ days }: { days: Day[] }) {
  const [focus, setFocus] = useState<number>();
  const peak = Math.max(...days.map((d) => d.revenue));
  const active = focus ?? days.findIndex((d) => d.revenue === peak);
  const point = days[active];
  return (
    <section className="paper revenue">
      <h2>
        <BarChart3 /> Faturamento diário
      </h2>
      <div className="point">
        {point && (
          <>
            <span>
              {dateLabel(point.date, {
                weekday: "short",
                day: "numeric",
                month: "short",
              })}
            </span>
            <strong>{money(point.revenue)}</strong>
          </>
        )}
      </div>
      <div className="barScroll">
        <div
          className="bars"
          style={{ minWidth: days.length * (days.length > 14 ? 31 : 39) }}
        >
          {days.map((d, i) => (
            <button
              key={d.date}
              type="button"
              aria-label={shortDate(d.date) + " · " + money(d.revenue)}
              aria-pressed={active === i}
              onMouseEnter={() => setFocus(i)}
              onFocus={() => setFocus(i)}
              onClick={() => setFocus(i)}
            >
              <i
                style={{
                  height:
                    Math.max(2, peak ? (d.revenue / peak) * 100 : 0) + "%",
                }}
              />
              <span>
                {days.length <= 7
                  ? dateLabel(d.date, { weekday: "short" }).replace(".", "")
                  : d.date.slice(-2)}
              </span>
            </button>
          ))}
        </div>
      </div>
      <details>
        <summary>Ver valores por dia</summary>
        <dl>
          {days.map((d) => (
            <div key={d.date}>
              <dt>
                {shortDate(d.date)}/{d.date.slice(0, 4)}
              </dt>
              <dd>{money(d.revenue)}</dd>
            </div>
          ))}
        </dl>
      </details>
    </section>
  );
}
export function Reports({ api, today }: PanelProps) {
  const [period, setPeriod] = useState({ from: addDays(today, -6), to: today });
  const [range, setRange] = useState(period);
  const [notice, setNotice] = useState("");
  const { data, isError, error, refetch } = useQuery({
    queryKey: ["report", period],
    queryFn: () => api<Report>("/staff/report?" + new URLSearchParams(period)),
    refetchInterval: 60000,
  });
  function apply(from: string, to: string) {
    if (from > to || Date.parse(to) - Date.parse(from) > 365 * 86400000) {
      setNotice(
        "Escolha de 1 a 366 dias, com a data inicial antes ou igual à final.",
      );
      return;
    }
    setNotice("");
    setRange({ from, to });
    setPeriod({ from, to });
    if (from === period.from && to === period.to) void refetch();
  }
  return (
    <>
      <div className="panelTitle">
        <h1>Relatórios</h1>
        <div className="switcher">
          {[7, 30].map((n) => (
            <button
              key={n}
              aria-pressed={
                period.from === addDays(today, 1 - n) && period.to === today
              }
              onClick={() => apply(addDays(today, 1 - n), today)}
            >
              Últimos {n} dias
            </button>
          ))}
        </div>
      </div>
      <form
        className="reportForm"
        onSubmit={(e) => {
          e.preventDefault();
          apply(range.from, range.to);
        }}
      >
        <label>
          De
          <input
            type="date"
            value={range.from}
            required
            onChange={(e) => setRange({ ...range, from: e.target.value })}
          />
        </label>
        <label>
          Até
          <input
            type="date"
            value={range.to}
            required
            onChange={(e) => setRange({ ...range, to: e.target.value })}
          />
        </label>
        <button className="secondary">Aplicar</button>
      </form>
      {notice && (
        <p className="notice" role="alert">
          {notice}
        </p>
      )}
      {isError ? (
        <p className="notice" role="alert">
          {errorText(error)}{" "}
          <button onClick={() => void refetch()}>Tentar novamente</button>
        </p>
      ) : !data ? (
        <p className="quiet" role="status">
          Carregando relatório…
        </p>
      ) : (
        <>
          <p className="quiet">
            Resultados de {shortDate(period.from)}/{period.from.slice(0, 4)} a{" "}
            {shortDate(period.to)}/{period.to.slice(0, 4)}
          </p>
          <div className="figures">
            <article className="paper">
              <p>
                <Wallet />
                Faturamento
              </p>
              <strong>{money(data.revenue)}</strong>
              <small>Valor dos serviços concluídos</small>
            </article>
            <article className="paper">
              <p>
                <CalendarCheck2 />
                Concluídos
              </p>
              <strong>{data.completed}</strong>
              <small>Atendimentos</small>
            </article>
            <article className="paper">
              <p>
                <UserRoundX />
                Taxa de faltas
              </p>
              <strong>{data.absenceRate.toLocaleString("pt-BR")}%</strong>
              <small>
                {data.completed + data.absent === 0
                  ? "Sem registros"
                  : data.absent +
                    (data.absent === 1 ? " falta em " : " faltas em ") +
                    (data.completed + data.absent)}
              </small>
            </article>
          </div>
          <div className="chartGrid">
            <RevenueChart key={period.from + period.to} days={data.days} />
            <section className="paper sales">
              <h2>
                <Scissors /> Serviços mais vendidos
              </h2>
              {!data.services.length && (
                <p className="quiet">Nenhum serviço concluído neste período.</p>
              )}
              <ol>
                {data.services.map((s) => (
                  <li key={s.serviceId}>
                    <div>
                      <strong>{s.name}</strong>
                      <span>{money(s.revenue)}</span>
                    </div>
                    <div>
                      <div className="track">
                        <i
                          style={{
                            width:
                              (s.count / data.services[0].count) * 100 + "%",
                          }}
                        />
                      </div>
                      <b>{s.count}×</b>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          </div>
          <p className="quiet">
            A taxa de faltas considera apenas atendimentos concluídos e faltas.
            Cancelamentos e reservas em aberto ficam fora dos cálculos.
          </p>
        </>
      )}
    </>
  );
}
