import { useEffect, useRef, useState } from "react";
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
  Link,
} from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Armchair,
  CalendarCheck2,
  Check,
  CheckCircle2,
  Clock3,
  Scissors,
  UserRound,
} from "lucide-react";
import {
  ApiError,
  remoteDemo,
  addDays,
  businessDate,
  cleanName,
  clockTime,
  dateLabel,
  endpoint,
  money,
  post,
  request,
  type Availability,
  type Booking,
  type Catalog,
  type Offering,
  type Receipt,
  type Session,
} from "./api";
import { DatePicker } from "./DatePicker";
import { Header, Hero, Steps, Summary } from "./Layout";
import { Login } from "./Login";
import { Staff } from "./Staff";

const defaultSlug = "barbearia-demo";
const titles = [
  "Escolha o serviço",
  "Escolha o profissional",
  "Escolha dia e horário",
  "Revise sua reserva",
];
const hints = [
  "Selecione o atendimento que você quer agendar.",
  "Veja quem realiza o serviço escolhido.",
  "Os horários abaixo seguem o fuso do estabelecimento.",
  "Confira os detalhes antes de confirmar.",
];

function BookingPage() {
  const { slug = defaultSlug } = useParams();
  const demo = slug === defaultSlug;
  const catalog = useQuery({
    queryKey: ["catalog", slug],
    queryFn: ({ signal }) =>
      request<Catalog>(endpoint(slug) + "/catalog", { signal }),
  });
  return (
    <>
      <Header demo={demo} staffSlug={slug} />
      <main className="shell">
        {catalog.data ? (
          <Wizard key={slug} slug={slug} catalog={catalog.data} demo={demo} />
        ) : catalog.isError ? (
          <div className="statusPanel" role="alert">
            <h1>Catálogo indisponível</h1>
            <p>
              Não foi possível carregar os serviços. Se a demonstração estiver
              iniciando, aguarde um minuto e tente de novo.
            </p>
            <button
              className="secondary"
              onClick={() => void catalog.refetch()}
            >
              Tentar novamente
            </button>
            {remoteDemo && (
              <p>
                <a href={"?local=1" + location.hash}>
                  Simular apenas neste navegador
                </a>
              </p>
            )}
          </div>
        ) : (
          <div className="statusPanel" role="status">
            Carregando serviços…
            {remoteDemo && (
              <p>
                Após um período sem uso, o servidor pode levar cerca de um
                minuto para iniciar.
              </p>
            )}
          </div>
        )}
      </main>
    </>
  );
}

function Wizard({
  slug,
  catalog,
  demo,
}: {
  slug: string;
  catalog: Catalog;
  demo: boolean;
}) {
  const navigate = useNavigate(),
    cache = useQueryClient();
  const today = businessDate(new Date(), catalog.zoneId);
  const [step, setStep] = useState(0),
    [serviceId, setService] = useState<number>(),
    [professionalId, setPro] = useState<number>(),
    [date, setDate] = useState(today),
    [start, setStart] = useState("");
  const [session, setSession] = useState<Session>(),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [uncertain, setUncertain] = useState(false);
  const submitLock = useRef(false),
    heading = useRef<HTMLHeadingElement>(null),
    previous = useRef(step);
  useEffect(() => {
    if (previous.current !== step) {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView?.({ block: "nearest" });
      previous.current = step;
    }
  }, [step]);
  const services = [
    ...new Map(catalog.offerings.map((o) => [o.serviceId, o])).values(),
  ];
  const service = services.find((o) => o.serviceId === serviceId);
  const pros = catalog.offerings.filter((o) => o.serviceId === serviceId);
  const professional = pros.find((o) => o.professionalId === professionalId);
  const key = ["slots", slug, professionalId, serviceId, date];
  const slots = useQuery({
    queryKey: key,
    enabled: step === 2 && !!professional,
    queryFn: ({ signal }) =>
      request<Availability>(
        endpoint(slug) +
          "/availability?" +
          new URLSearchParams({
            serviceId: String(serviceId),
            professionalId: String(professionalId),
            date,
          }),
        { signal },
      ),
  });
  function go(n: number) {
    if (submitLock.current || uncertain) return;
    setNotice("");
    setStep(n);
  }
  function selectService(o: Offering) {
    if (serviceId !== o.serviceId) {
      setService(o.serviceId);
      setPro(undefined);
      setStart("");
    }
  }
  function chooseDate(v: string) {
    setDate(v);
    setStart("");
    setNotice("");
  }
  function receipt(b: Booking) {
    const data: Receipt = {
      id: b.id,
      business: cleanName(catalog.name),
      service: service!.serviceName,
      professional: cleanName(professional!.professionalName),
      start: b.startsAt,
      end: b.endsAt,
      price: b.bookedPrice,
      zone: catalog.zoneId,
    };
    void cache.invalidateQueries({ queryKey: ["slots", slug] });
    navigate("/agendar/" + encodeURIComponent(slug) + "/confirmacao", {
      replace: true,
      state: data,
    });
  }
  async function confirm() {
    if (!session || !professional || !start || submitLock.current) return;
    submitLock.current = true;
    setBusy(true);
    setNotice("");
    const url = endpoint(slug) + "/appointments";
    try {
      if (uncertain) {
        for (let offset = 0; ; offset += 100) {
          const page = await request<Booking[]>(
            url + "?limit=100&offset=" + offset,
            { headers: { Authorization: "Bearer " + session.accessToken } },
          );
          const found = page.find(
            (b) =>
              b.status !== "cancelled" &&
              b.professionalId === professionalId &&
              b.serviceId === serviceId &&
              Date.parse(b.startsAt) === Date.parse(start),
          );
          if (found) {
            receipt(found);
            return;
          }
          if (page.length < 100) break;
        }
        setUncertain(false);
        setNotice(
          "Nenhuma reserva foi encontrada para esse horário. Você pode confirmar novamente.",
        );
        return;
      }
      const body = { professionalId, serviceId, startsAt: start };
      let booking: Booking;
      try {
        booking = await post<Booking>(url, body, session.accessToken);
      } catch (e) {
        if (!(e instanceof ApiError) || e.status !== 401) throw e;
        const fresh = await post<Session>("/api/auth/refresh", {
          refreshToken: session.refreshToken,
        });
        setSession(fresh);
        booking = await post<Booking>(url, body, fresh.accessToken);
      }
      receipt(booking);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setStart("");
        setStep(2);
        setNotice(
          "Esse horário acabou de ficar indisponível. Escolha outro para continuar.",
        );
        await cache.invalidateQueries({ queryKey: key });
      } else if (
        e instanceof ApiError &&
        (e.status === 401 || e.status === 403)
      ) {
        setSession(undefined);
        setNotice("Entre com sua conta de cliente para continuar.");
      } else if (!(e instanceof ApiError) || e.status >= 500) {
        setUncertain(true);
        setNotice(
          "A resposta da reserva não chegou. Verifique se ela foi registrada.",
        );
      } else
        setNotice(
          "Não foi possível concluir a reserva. Confira os dados e tente novamente.",
        );
    } finally {
      submitLock.current = false;
      setBusy(false);
    }
  }
  const selected =
    step === 0
      ? !!service
      : step === 1
        ? !!professional
        : !!start &&
          !slots.isError &&
          !!slots.data?.slots.some((s) => s.start === start);
  const summary = (
    <Summary
      service={service}
      professional={professional}
      date={step >= 2 ? date : undefined}
      start={start}
      zone={catalog.zoneId}
    />
  );
  return (
    <>
      <Hero catalog={catalog} demo={demo} />
      <Steps step={step} go={go} locked={busy || uncertain} />
      <div className={"workspace stage-" + step}>
        <section className="picker">
          <div className="intro">
            <p className="kicker">
              Etapa {String(step + 1).padStart(2, "0")} <span>/ 04</span>
            </p>
            <h2 ref={heading} tabIndex={-1}>
              {titles[step]}
            </h2>
            <p className="hint">{hints[step]}</p>
          </div>
          {notice && (
            <div className="notice" role="alert">
              {notice}
            </div>
          )}
          {step === 0 && (
            <div className="choices" role="group" aria-label="Serviços">
              {services.length === 0 ? (
                <p role="status">Ainda não há serviços disponíveis.</p>
              ) : (
                services.map((o, i) => (
                  <button
                    className="choice"
                    key={o.serviceId}
                    aria-pressed={serviceId === o.serviceId}
                    onClick={() => selectService(o)}
                  >
                    <span className={"choiceIcon icon-" + (i % 2)}>
                      {i % 2 ? <Armchair /> : <Scissors />}
                    </span>
                    <span className="choiceText">
                      <strong>{o.serviceName}</strong>
                      <small>
                        <Clock3 />
                        {o.minutes} min
                      </small>
                    </span>
                    <b className="price">{money(o.price)}</b>
                    <span className="radio">
                      {serviceId === o.serviceId && <Check />}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
          {step === 1 && (
            <div className="choices" role="group" aria-label="Profissionais">
              {pros.map((o) => (
                <button
                  key={o.professionalId}
                  className="choice"
                  aria-pressed={professionalId === o.professionalId}
                  onClick={() => {
                    if (professionalId !== o.professionalId) setStart("");
                    setPro(o.professionalId);
                  }}
                >
                  <span className="choiceIcon">
                    <UserRound />
                  </span>
                  <span className="choiceText">
                    <strong>{cleanName(o.professionalName)}</strong>
                    <small>
                      {o.serviceName} · {o.minutes} min
                    </small>
                  </span>
                  <span className="radio">
                    {professionalId === o.professionalId && <Check />}
                  </span>
                </button>
              ))}
            </div>
          )}
          {step === 2 && (
            <>
              <DatePicker today={today} date={date} onChange={chooseDate} />
              <h3 className="slotTitle">Horários disponíveis</h3>
              <p className="zone">{catalog.zoneId.replaceAll("_", " ")}</p>
              {slots.isPending ? (
                <p role="status" className="feedback">
                  Buscando horários…
                </p>
              ) : slots.isError ? (
                <div className="feedback" role="alert">
                  Falha ao buscar horários.{" "}
                  <button onClick={() => void slots.refetch()}>
                    Tentar novamente
                  </button>
                </div>
              ) : slots.data.slots.length === 0 ? (
                <div className="feedback" role="status">
                  Sem horários disponíveis neste dia.{" "}
                  <button onClick={() => chooseDate(addDays(date, 1))}>
                    Ver dia seguinte
                  </button>
                </div>
              ) : (
                <div
                  className="slots"
                  role="group"
                  aria-label="Horários disponíveis"
                >
                  {slots.data.slots.map((s) => (
                    <button
                      key={s.start}
                      aria-pressed={start === s.start}
                      onClick={() => {
                        setStart(s.start);
                        setNotice("");
                      }}
                    >
                      {clockTime(s.start, catalog.zoneId)}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          {step === 3 && (
            <>
              <div className="mobileReview">{summary}</div>
              {!session ? (
                <Login
                  demo={demo}
                  showcase={catalog.showcase}
                  onLogin={(s) => {
                    setSession(s);
                    setNotice("");
                  }}
                />
              ) : (
                <div className="signed">
                  <CheckCircle2 /> Conta de cliente conectada
                </div>
              )}
            </>
          )}
          <div className="actions">
            {step > 0 && (
              <button
                className="back"
                disabled={busy || uncertain}
                onClick={() => go(step - 1)}
              >
                <ArrowLeft />
                Voltar
              </button>
            )}
            {step < 3 ? (
              <button
                className="primary"
                disabled={!selected}
                onClick={() => go(step + 1)}
              >
                Continuar <ArrowRight />
              </button>
            ) : (
              <button
                className="primary"
                disabled={!session || busy}
                onClick={() => void confirm()}
              >
                {busy
                  ? "Aguarde…"
                  : uncertain
                    ? "Verificar reserva"
                    : "Confirmar reserva"}
                <Check />
              </button>
            )}
          </div>
        </section>
        <div className="side">{summary}</div>
      </div>
    </>
  );
}

function Confirmation() {
  const receiptHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    receiptHeading.current?.focus({ preventScroll: true });
    document.documentElement.scrollIntoView?.({ block: "start" });
  }, []);
  const { slug } = useParams();
  const data = useLocation().state as Receipt | undefined;
  if (!data?.id) return <Navigate to={"/agendar/" + slug} replace />;
  return (
    <>
      <Header demo={slug === defaultSlug} />
      <main className="receipt">
        <div className="receiptMark">
          <CalendarCheck2 />
        </div>
        <p className="kicker">Reserva #{data.id}</p>
        <h1 ref={receiptHeading} tabIndex={-1}>
          Horário reservado!
        </h1>
        <p className="receiptBusiness">{data.business}</p>
        <div className="receiptDate">
          <strong>
            {dateLabel(businessDate(new Date(data.start), data.zone), {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </strong>
          <span>
            {clockTime(data.start, data.zone)} –{" "}
            {clockTime(data.end, data.zone)}
          </span>
        </div>
        <dl>
          <div>
            <dt>Serviço</dt>
            <dd>{data.service}</dd>
          </div>
          <div>
            <dt>Profissional</dt>
            <dd>{data.professional}</dd>
          </div>
          <div>
            <dt>Total</dt>
            <dd>{money(data.price)}</dd>
          </div>
        </dl>
        <Link className="primary" replace to={"/agendar/" + slug}>
          Fazer outro agendamento <ArrowRight />
        </Link>
        {import.meta.env.MODE === "pages" && (
          <Link
            className="back"
            to={"/painel/" + slug}
            state={{ date: businessDate(new Date(data.start), data.zone) }}
          >
            Ver na agenda da equipe
          </Link>
        )}
      </main>
    </>
  );
}
export function App() {
  return (
    <Routes>
      <Route path="/painel/:slug" element={<Staff />} />
      <Route path="/agendar/:slug" element={<BookingPage />} />
      <Route path="/agendar/:slug/confirmacao" element={<Confirmation />} />
      <Route
        path="*"
        element={<Navigate replace to={"/agendar/" + defaultSlug} />}
      />
    </Routes>
  );
}
