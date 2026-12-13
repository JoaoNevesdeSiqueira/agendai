import { useState } from "react";
import { Link, useParams, useLocation } from "react-router-dom";
import {
  useQuery,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import {
  CalendarDays,
  ChartNoAxesCombined,
  SlidersHorizontal,
  LogOut,
  ArrowLeft,
} from "lucide-react";
import { Header } from "./Layout";
import { Login } from "./Login";
import {
  businessDate,
  remoteDemo,
  cleanName,
  endpoint,
  request,
  type Catalog,
  type Session,
} from "./api";
import { staffApi } from "./staff-api";
import { Agenda } from "./Agenda";
import { Reports } from "./Reports";
import { Settings } from "./Settings";
import "./staff.css";

export function Staff() {
  const { slug = "" } = useParams();
  return <Workspace key={slug} slug={slug} />;
}
function Workspace({ slug }: { slug: string }) {
  const [login, setLogin] = useState<Session>(),
    [expired, setExpired] = useState(false);
  const demo = slug === "barbearia-demo";
  const catalog = useQuery({
    queryKey: ["catalog", slug],
    queryFn: () => request<Catalog>(endpoint(slug) + "/catalog"),
  });
  const back = (
    <Link to={"/agendar/" + encodeURIComponent(slug)}>
      <ArrowLeft size={15} />
      Agendar
    </Link>
  );
  if (!login || !catalog.data)
    return (
      <>
        <Header demo={demo}>{back}</Header>
        <main className="shell staff entry">
          <div className={"hero" + (demo ? " photo" : "")}>
            <div>
              <p className="kicker heroKicker">Área da equipe</p>
              <h1>{catalog.data ? cleanName(catalog.data.name) : "Agendaí"}</h1>
            </div>
          </div>
          <section>
            <h2>Painel da equipe</h2>
            {expired && (
              <p className="notice" role="alert">
                Sessão encerrada. Entre novamente.
              </p>
            )}
            {catalog.isError ? (
              <p role="alert">
                Negócio indisponível.{" "}
                <button
                  className="secondary"
                  onClick={() => void catalog.refetch()}
                >
                  Tentar novamente
                </button>
                {remoteDemo && (
                  <a href={"?local=1" + location.hash}>
                    Simular apenas neste navegador
                  </a>
                )}
              </p>
            ) : !catalog.data ? (
              <p role="status">
                {remoteDemo
                  ? "Carregando a agenda… O servidor pode levar cerca de um minuto para iniciar."
                  : "Carregando…"}
              </p>
            ) : (
              <Login
                staff
                demo={demo}
                showcase={catalog.data.showcase}
                onLogin={setLogin}
              />
            )}
          </section>
        </main>
      </>
    );
  return (
    <Dashboard
      catalog={catalog.data}
      session={login}
      slug={slug}
      logout={(expired) => {
        setExpired(expired);
        setLogin(undefined);
      }}
    />
  );
}
const tabs = [
  ["Agenda", CalendarDays, true],
  ["Relatórios", ChartNoAxesCombined, true],
  ["Cadastros", SlidersHorizontal, false],
] as const;
function Dashboard({
  catalog,
  session,
  slug,
  logout,
}: {
  catalog: Catalog;
  session: Session;
  slug: string;
  logout: (expired: boolean) => void;
}) {
  const owner = session.role === "owner",
    zone = catalog.zoneId;
  const [tab, setTab] = useState(0);
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: false, gcTime: 0 } },
      }),
  );
  const [api] = useState(() => staffApi(slug, session, () => logout(true)));
  const props = { api, zone, today: businessDate(new Date(), zone) };
  const initial = useLocation().state?.date;
  return (
    <QueryClientProvider client={client}>
      <Header demo={slug === "barbearia-demo"}>
        <button
          onClick={() => {
            client.clear();
            logout(false);
          }}
        >
          <LogOut size={16} /> Sair
        </button>
      </Header>
      <main className="shell staff">
        <div className="staffHead">
          <span className="kicker">{owner ? "Dono" : "Profissional"}</span>
          <strong>{cleanName(catalog.name)}</strong>
          <span>
            {zone === "America/Sao_Paulo"
              ? "Horário de São Paulo"
              : zone.replaceAll("_", " ")}
          </span>
        </div>
        {owner && (
          <nav aria-label="Painel">
            {tabs
              .filter(
                ([, , visibleInShowcase]) =>
                  !catalog.showcase || visibleInShowcase,
              )
              .map(([title, Icon], i) => (
                <button
                  key={title}
                  aria-current={tab === i ? "page" : undefined}
                  onClick={() => setTab(i)}
                >
                  <Icon size={18} />
                  {title}
                </button>
              ))}
          </nav>
        )}
        {tab === 0 ? (
          <Agenda {...props} owner={owner} initial={initial} />
        ) : tab === 1 ? (
          <Reports {...props} />
        ) : (
          <Settings {...props} />
        )}
      </main>
    </QueryClientProvider>
  );
}
