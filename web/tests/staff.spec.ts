import { test, expect, type Page } from "@playwright/test";
import {
  addDays,
  businessDate,
  money,
  type Availability,
  type Booking,
} from "../src/api";
const base = "/api/businesses/barbearia-demo";
const zone = "America/Sao_Paulo";
const password = "DemoAgenda2026!";
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
async function enter(page: Page, role: string) {
  await page.goto("/painel/barbearia-demo");
  await button(page, role).click();
  await expect(page.locator(".visitHeading")).toBeVisible();
}
test("professional confirms a customer's booking and owner cancels it from the weekly view", async ({
  page,
  request,
}) => {
  const login = await request.post("/api/auth/login", {
    data: { email: "cliente@agendai.example", password },
  });
  const headers = {
    Authorization: "Bearer " + (await login.json()).accessToken,
  };
  let date = addDays(businessDate(new Date(), zone), 31);
  let start;
  for (let i = 0; i < 7; i++) {
    const available = await request.get(base + "/availability", {
      params: { serviceId: 1, professionalId: 1, date },
    });
    start = ((await available.json()) as Availability).slots[0]?.start;
    if (start) break;
    date = addDays(date, 1);
  }
  expect(start).toBeTruthy();
  const created = await request.post(base + "/appointments", {
    headers,
    data: { professionalId: 1, serviceId: 1, startsAt: start },
  });
  expect(created.status()).toBe(201);
  const { id } = (await created.json()) as Booking;
  const row = page.locator(".visitRow").filter({ hasText: "#" + id + " ·" });
  try {
    await enter(page, "Profissional");
    await expect(button(page, "Relatórios")).toHaveCount(0);
    await expect(button(page, "Cadastros")).toHaveCount(0);
    await page.getByLabel("Data da agenda").fill(date);
    await row.click();
    await button(page, "Confirmar presença").click();
    await button(page, "Confirmar alteração").click();
    await expect(row).toContainText("Confirmado");
    await button(page, "Sair").click();
    await button(page, "Dono").click();
    await page.getByLabel("Data da agenda").fill(date);
    await button(page, "Semana").click();
    await expect(page.locator(".weekStrip button")).toHaveCount(7);
    await expect(row).toContainText("Confirmado");
    await row.click();
    await button(page, "Cancelar reserva").click();
    await button(page, "Confirmar alteração").click();
    await expect(row).toContainText("Cancelado");
    expect(
      (
        await (
          await request.get(base + "/appointments/" + id, { headers })
        ).json()
      ).status,
    ).toBe("cancelled");
  } finally {
    expect(
      (
        await request.post(base + "/appointments/" + id + "/cancel", {
          headers,
        })
      ).ok(),
    ).toBeTruthy();
  }
});
test("owner report agrees with the team's appointments and handles an empty interval", async ({
  page,
  request,
}) => {
  await enter(page, "Dono");
  const today = await page.getByLabel("Data da agenda").inputValue();
  const from = addDays(today, -6);
  const token = await request.post("/api/auth/login", {
    data: { email: "dono@agendai.example", password },
  });
  const headers = {
    Authorization: "Bearer " + (await token.json()).accessToken,
  };
  const rows: Booking[] = [];
  for (let offset = 0; ; offset += 100) {
    const res = await request.get(base + "/appointments", {
      headers,
      params: { limit: 100, offset },
    });
    expect(res.ok()).toBeTruthy();
    const batch = (await res.json()) as Booking[];
    rows.push(
      ...batch.filter((b) => {
        const d = businessDate(new Date(b.startsAt), zone);
        return d >= from && d <= today;
      }),
    );
    if (batch.length < 100) break;
  }
  const completed = rows.filter((b) => b.status === "completed");
  const cents = completed.reduce(
    (n, v) => n + Math.round(v.bookedPrice * 100),
    0,
  );
  const absent = rows.filter((b) => b.status === "no_show").length;
  const rate = absent
    ? Math.round((10000 * absent) / (absent + completed.length)) / 100
    : 0;
  await button(page, "Relatórios").click();
  const totals = page.locator(".figures strong");
  await expect(totals).toHaveText([
    money(cents / 100),
    String(completed.length),
    rate.toLocaleString("pt-BR") + "%",
  ]);
  await expect(page.locator(".bars button")).toHaveCount(7);
  await button(page, "Últimos 30 dias").click();
  await expect(page.locator(".bars button")).toHaveCount(30);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await page.getByLabel("De", { exact: true }).fill("2001-02-02");
  await page.getByLabel("Até", { exact: true }).fill("2001-02-01");
  await button(page, "Aplicar").click();
  await expect(page.getByRole("alert")).toContainText("366 dias");
  await page.getByLabel("Até", { exact: true }).fill("2001-02-02");
  await button(page, "Aplicar").click();
  await expect(totals).toHaveText([money(0), "0", "0%"]);
  await expect(
    page.getByText("Nenhum serviço concluído neste período."),
  ).toBeVisible();
});
if (process.env.E2E_DISPOSABLE_DB === "true") {
  test("owner creates staff, service, shifts and leave in an isolated database", async ({
    page,
    request,
  }) => {
    await enter(page, "Dono");
    const today = await page.getByLabel("Data da agenda").inputValue();
    let date = addDays(today, 8);
    while (new Date(date + "T12:00Z").getUTCDay() !== 1)
      date = addDays(date, 1);
    await button(page, "Cadastros").click();
    await button(page, "Profissional").click();
    const email = "bia" + Date.now() + "@agendai.example";
    await page.getByLabel("Nome").fill("Bia");
    await page.getByLabel("E-mail de acesso").fill(email);
    await page.getByLabel("Senha de acesso").fill(password);
    await page.getByLabel("Corte", { exact: true }).check();
    await button(page, "Salvar profissional").click();
    await expect(page.getByRole("status")).toContainText(
      "Profissional cadastrado",
    );
    await button(page, "Serviço").click();
    await page.getByLabel("Nome").fill("Barba");
    await page.getByLabel("Duração em minutos").fill("30");
    await page.getByLabel("Preço em reais").fill("24.90");
    await page.getByLabel("Bia").check();
    await button(page, "Salvar serviço").click();
    await expect(page.getByRole("status")).toContainText("Serviço cadastrado");
    await button(page, "Expediente").click();
    await expect(
      page.getByRole("combobox").locator("option:checked"),
    ).toHaveText("Bia");
    await page.getByLabel("Seg", { exact: true }).check();
    await page.getByLabel("Incluir pausa").check();
    await button(page, "Salvar expediente").click();
    await expect(page.getByRole("status")).toContainText(
      "Expediente atualizado",
    );
    const { professionalId, serviceId } = (
      await (await request.get(base + "/catalog")).json()
    ).offerings.find((v: { serviceName: string }) => v.serviceName === "Barba");
    async function slots() {
      return (
        (await (
          await request.get(base + "/availability", {
            params: { professionalId, serviceId, date },
          })
        ).json()) as Availability
      ).slots;
    }
    expect(await slots()).toHaveLength(30);
    await button(page, "Folga").click();
    await page.getByLabel("Primeiro dia").fill(date);
    await page.getByLabel("Último dia").fill(date);
    await button(page, "Salvar folga").click();
    await expect(page.getByRole("status")).toContainText("Folga cadastrada");
    expect(await slots()).toHaveLength(0);
    await button(page, "Sair").click();
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Senha").fill(password);
    await button(page, "Entrar").click();
    await expect(page.getByText("Agenda livre")).toBeVisible();
  });
}
