import { afterEach, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { App } from "./App";
import { staffApi } from "./staff-api";
import { Agenda } from "./Agenda";
const session = {
  role: "professional",
  accessToken: "old",
  refreshToken: "once",
};
const zone = "America/Sao_Paulo";
afterEach(() => vi.unstubAllGlobals());

it("blocks customer sign-in before any staff query", async () => {
  const user = userEvent.setup();
  const network = vi.fn((url: string) =>
    Promise.resolve(
      Response.json(
        url.endsWith("/catalog")
          ? { name: "Loja", zoneId: zone, offerings: [] }
          : { ...session, role: "customer" },
      ),
    ),
  );
  vi.stubGlobal("fetch", network);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={["/painel/loja"]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await user.type(
    await screen.findByLabelText("E-mail"),
    "cliente@agendai.example",
  );
  await user.type(screen.getByLabelText("Senha"), "password");
  await user.click(screen.getByRole("button", { name: "Entrar" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "profissional ou dono",
  );
  expect(network).toHaveBeenCalledTimes(2);
});
it("rotates the refresh token once when two reads expire together", async () => {
  let rotations = 0;
  const expire = vi.fn();
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url.endsWith("/refresh")) {
      expect(JSON.parse(init.body as string)).toEqual({ refreshToken: "once" });
      rotations++;
      return Response.json({ ...session, accessToken: "new" });
    }
    return new Headers(init.headers).get("Authorization") === "Bearer new"
      ? Response.json("ok")
      : new Response(null, { status: 401 });
  });
  const api = staffApi("loja", session, expire);
  expect(
    await Promise.all([api("/staff/agenda"), api("/staff/settings")]),
  ).toEqual(["ok", "ok"]);
  expect(rotations).toBe(1);
  expect(expire).not.toHaveBeenCalled();
});
it("retries failed agenda reads and limits past visits to permitted actions", async () => {
  const user = userEvent.setup();
  const today = "2020-03-02";
  const visit = {
    professional: "Alex",
    customer: "c@agendai.example",
    service: "Corte",
    id: 8,
    status: "confirmed",
    startsAt: today + "T12:00Z",
    endsAt: today + "T12:30Z",
    bookedPrice: 45,
  };
  const network = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 500 }))
    .mockResolvedValueOnce(
      Response.json({
        from: today,
        to: today,
        cancellationNoticeMinutes: 120,
        visits: [visit],
      }),
    );
  vi.stubGlobal("fetch", network);
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <Agenda
        owner={false}
        today={today}
        zone={zone}
        api={staffApi("loja", session, vi.fn())}
      />
    </QueryClientProvider>,
  );
  await user.click(await screen.findByText("Tentar novamente"));
  await user.click(await screen.findByText("Corte"));
  expect(screen.getByText("Concluir atendimento")).toBeVisible();
  expect(screen.getByText("Registrar falta")).toBeVisible();
  expect(screen.queryByText("Cancelar reserva")).not.toBeInTheDocument();
});
