import { afterEach, describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { App } from "./App";
import { businessDate, clockTime } from "./api";
const base = {
  serviceId: 1,
  serviceName: "Corte",
  minutes: 30,
  price: 45,
  professionalId: 1,
  professionalName: "Alex",
};
const catalog = {
  name: "Barbearia do Bairro (demo)",
  zoneId: "America/Sao_Paulo",
  offerings: [
    base,
    {
      ...base,
      serviceId: 2,
      serviceName: "Barba",
      professionalId: 2,
      professionalName: "Bia",
    },
  ],
};
function setup(
  handler: (url: string, init?: RequestInit) => Response | Promise<Response>,
) {
  vi.stubGlobal("fetch", vi.fn(handler));
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/agendar/barbearia-demo"]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}
afterEach(() => vi.unstubAllGlobals());
describe("booking flow", () => {
  it("recovers a saved booking after a lost response without posting it twice", async () => {
    const start = "2030-01-05T12:00:00Z",
      end = "2030-01-05T12:30:00Z";
    let writes = 0;
    const user = setup((url, init) => {
      if (url.endsWith("/catalog")) return Response.json(catalog);
      if (url.includes("/availability?"))
        return Response.json({ slots: [{ start, end }] });
      if (url.endsWith("/login"))
        return Response.json({
          accessToken: "access",
          role: "customer",
          refreshToken: "refresh",
        });
      if (init?.method === "POST") {
        writes++;
        throw new TypeError("Connection lost");
      }
      return Response.json([
        {
          id: 73,
          serviceId: 1,
          professionalId: 1,
          startsAt: start,
          endsAt: end,
          bookedPrice: 45,
          status: "scheduled",
        },
      ]);
    });
    await user.click(await screen.findByRole("button", { name: /Corte/ }));
    await user.click(screen.getByRole("button", { name: "Continuar" }));
    await user.click(screen.getByRole("button", { name: /Alex/ }));
    await user.click(screen.getByRole("button", { name: "Continuar" }));
    await user.click(await screen.findByRole("button", { name: "09:00" }));
    await user.click(screen.getByRole("button", { name: "Continuar" }));
    await user.click(
      screen.getByRole("button", { name: "Usar conta de demonstração" }),
    );
    await user.click(screen.getByRole("button", { name: "Confirmar reserva" }));
    await user.click(
      await screen.findByRole("button", { name: "Verificar reserva" }),
    );
    expect(await screen.findByText("Reserva #73")).toBeVisible();
    expect(writes).toBe(1);
  });
  it("shows loading and recovers from a catalog error", async () => {
    let ready = false;
    let release!: (r: Response) => void;
    const user = setup(() =>
      ready ? Response.json(catalog) : new Promise((r) => (release = r)),
    );
    expect(screen.getByRole("status")).toHaveTextContent("Carregando");
    release(new Response(null, { status: 503 }));
    await screen.findByRole("alert");
    ready = true;
    await user.click(screen.getByRole("button", { name: "Tentar novamente" }));
    await screen.findByRole("heading", { name: "Escolha o serviço" });
  });
  it("filters professionals and clears downstream selection after switching service", async () => {
    const user = setup(() => Response.json(catalog));
    const next = () => screen.getByRole("button", { name: "Continuar" });
    await user.click(await screen.findByRole("button", { name: /Corte/ }));
    await user.click(next());
    await user.click(screen.getByRole("button", { name: /Alex/ }));
    await user.click(screen.getByRole("button", { name: "Voltar" }));
    await user.click(screen.getByRole("button", { name: /Barba/ }));
    await user.click(next());
    expect(screen.queryByRole("button", { name: /Alex/ })).toBeNull();
    expect(next()).toBeDisabled();
    expect(screen.getByRole("button", { name: /Bia/ })).toBeEnabled();
  });
  it("handles no availability, retry and the business time zone", async () => {
    let response: Response = Response.json({ slots: [] });
    const user = setup((url) =>
      url.endsWith("/catalog") ? Response.json(catalog) : response.clone(),
    );
    await user.click(await screen.findByRole("button", { name: /Corte/ }));
    await user.click(screen.getByRole("button", { name: "Continuar" }));
    await user.click(screen.getByRole("button", { name: /Alex/ }));
    await user.click(screen.getByRole("button", { name: "Continuar" }));
    await screen.findByText(/Sem horários disponíveis/);
    response = new Response(null, { status: 500 });
    await user.click(screen.getByRole("button", { name: "Ver dia seguinte" }));
    await screen.findByRole("alert");
    response = Response.json({
      slots: [{ start: "2030-01-05T12:00:00Z", end: "2030-01-05T12:30:00Z" }],
    });
    await user.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(
      await within(
        await screen.findByRole("group", { name: "Horários disponíveis" }),
      ).findByRole("button", { name: "09:00" }),
    ).toBeEnabled();
    expect(
      businessDate(new Date("2030-01-05T01:00Z"), "America/Sao_Paulo"),
    ).toBe("2030-01-04");
    expect(clockTime("2030-01-05T12:00Z", "America/Sao_Paulo")).toBe("09:00");
  });
});
