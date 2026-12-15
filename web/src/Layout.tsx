import {
  CalendarCheck2,
  CalendarDays,
  Check,
  Clock3,
  Scissors,
  Ticket,
  UserRound,
  UsersRound,
} from "lucide-react";
import { type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  cleanName,
  sharedDemoAvailable,
  localDemo,
  remoteDemo,
  money,
  clockTime,
  dateLabel,
  type Catalog,
  type Offering,
} from "./api";
export function DemoAlternative({ loading = false }: { loading?: boolean }) {
  if (!remoteDemo) return null;
  return (
    <span className="demoAlternative">
      {loading &&
        "Após um período sem uso, o servidor pode levar mais de um minuto para iniciar. "}
      <a href={"?local=1" + location.hash}>Simular apenas neste navegador</a>
    </span>
  );
}
export function Header({
  demo,
  staffSlug,
  children,
}: {
  demo: boolean;
  staffSlug?: string;
  children?: ReactNode;
}) {
  return (
    <>
      <header className="top">
        <div className="shell mast">
          <div className="brand">
            <span className="brandIcon">
              <CalendarCheck2 size={21} />
            </span>
            Agenda<span className="brandAccent">í</span>
          </div>
          <div className="mastLinks">
            {demo && (
              <span className="demoTag">
                <i />
                {localDemo ? "Simulação local" : "Demonstração"}
              </span>
            )}
            {staffSlug && (
              <Link to={"/painel/" + encodeURIComponent(staffSlug)}>
                Painel
              </Link>
            )}
            {children}
          </div>
        </div>
      </header>
      {demo && sharedDemoAvailable && (
        <aside className="demoMode" aria-label="Modo da demonstração">
          <div className="shell">
            <span>
              {localDemo
                ? "Reservas só neste navegador"
                : "Reservas compartilhadas"}
            </span>
            <a href={(localDemo ? "?online=1" : "?local=1") + location.hash}>
              {localDemo ? "Usar API Java" : "Usar simulação local"}
            </a>
          </div>
        </aside>
      )}
    </>
  );
}
export function Hero({ catalog, demo }: { catalog: Catalog; demo: boolean }) {
  const name = cleanName(catalog.name);
  const pros = new Set(catalog.offerings.map((o) => o.professionalId)).size;
  const services = new Set(catalog.offerings.map((o) => o.serviceId)).size;
  return (
    <section className={"hero" + (demo ? " photo" : "")} aria-label={name}>
      <div className="heroInner">
        <span className="kicker heroKicker">
          <span className="barLine" />
          Agendamento online
        </span>
        <h1>{name}</h1>
        <div className="heroMeta">
          <span>
            <Scissors />
            {services} {services === 1 ? "serviço" : "serviços"}
          </span>
          <i />
          <span>
            <UsersRound />
            {pros} {pros === 1 ? "profissional" : "profissionais"}
          </span>
        </div>
      </div>
    </section>
  );
}
export const stages = ["Serviço", "Profissional", "Horário", "Revisão"];
export function Steps({
  step,
  go,
  locked,
}: {
  step: number;
  go: (i: number) => void;
  locked: boolean;
}) {
  return (
    <nav aria-label="Etapas do agendamento">
      <ol className="steps">
        {stages.map((label, i) => (
          <li
            key={label}
            className={i === step ? "active" : i < step ? "done" : ""}
          >
            <button
              disabled={i >= step || locked}
              aria-current={step === i ? "step" : undefined}
              onClick={() => go(i)}
            >
              <span className="stepDot">
                {i < step ? <Check size={13} /> : i + 1}
              </span>
              {label}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
export function Summary({
  service,
  professional,
  date,
  start,
  zone,
}: {
  service?: Offering;
  professional?: Offering;
  date?: string;
  start?: string;
  zone: string;
}) {
  const rows: [ReactNode, string, string | undefined][] = [
    [<Scissors />, "Serviço", service?.serviceName],
    [
      <UserRound />,
      "Profissional",
      professional && cleanName(professional.professionalName),
    ],
    [
      <CalendarDays />,
      "Data",
      date &&
        dateLabel(date, { day: "numeric", month: "short", year: "numeric" }),
    ],
    [<Clock3 />, "Horário", start && clockTime(start, zone)],
  ];
  return (
    <aside className="summary" aria-label="Resumo da reserva">
      <div className="summaryHead">
        <Ticket />
        <h2>Sua reserva</h2>
      </div>
      <dl>
        {rows.map(([icon, label, value]) => (
          <div key={label}>
            <dt>
              {icon}
              {label}
            </dt>
            <dd className={value ? "" : "unset"}>{value || "—"}</dd>
          </div>
        ))}
      </dl>
      <div className="total">
        <span>Total</span>
        <strong>{service ? money(service.price) : "—"}</strong>
      </div>
    </aside>
  );
}
