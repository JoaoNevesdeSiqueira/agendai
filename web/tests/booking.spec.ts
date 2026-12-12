import {
  expect,
  test,
  type Page,
  type APIRequestContext,
} from "@playwright/test";
import {
  addDays,
  businessDate,
  clockTime,
  type Availability,
  type Booking,
} from "../src/api";
const base = "/api/businesses/barbearia-demo";
async function login(request: APIRequestContext, email: string) {
  const res = await request.post("/api/auth/login", {
    data: { email, password: "DemoAgenda2026!" },
  });
  expect(res.ok()).toBeTruthy();
  return (await res.json()).accessToken as string;
}
async function ready(page: Page, request: APIRequestContext, days: number) {
  let date = addDays(businessDate(new Date(), "America/Sao_Paulo"), days);
  let found: Availability | undefined;
  for (let n = 0; n < 7; n++) {
    const response = await request.get(base + "/availability", {
      params: { serviceId: 1, professionalId: 1, date },
    });
    expect(response.ok()).toBeTruthy();
    found = await response.json();
    if (found!.slots.length >= 2) break;
    date = addDays(date, 1);
  }
  expect(found!.slots.length).toBeGreaterThanOrEqual(2);
  await page.goto("/");
  await page
    .getByRole("button", { name: /^Corte .*min/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("button", { name: /Alex/ }).click();
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByLabel("Escolher outra data").fill(date);
  const slot = found!.slots[0];
  await page
    .getByRole("button", {
      name: clockTime(slot.start, "America/Sao_Paulo"),
      exact: true,
    })
    .click();
  await page.getByRole("button", { name: "Continuar" }).click();
  await page
    .getByRole("button", { name: "Usar conta de demonstração" })
    .click();
  await expect(
    page.getByRole("button", { name: "Confirmar reserva" }),
  ).toBeEnabled();
  return { date, slot };
}
test("mobile client books an actual slot and the professional sees it", async ({
  page,
  request,
}) => {
  const owner = await login(request, "dono@agendai.example"),
    pro = await login(request, "alex@agendai.example");
  const { slot } = await ready(page, request, 15);
  let created: Booking | undefined;
  try {
    const response = page.waitForResponse(
      (r) =>
        r.url().endsWith("/appointments") && r.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Confirmar reserva" }).click();
    const saved = await response;
    expect(saved.status()).toBe(201);
    created = await saved.json();
    await expect(
      page.getByRole("heading", { name: "Horário reservado!" }),
    ).toBeVisible();
    await expect(page.getByText("Reserva #" + created!.id)).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const item = await request.get(base + "/appointments/" + created!.id, {
      headers: { Authorization: "Bearer " + pro },
    });
    expect(item.status()).toBe(200);
    const record = await item.json();
    expect(record.status).toBe("scheduled");
    expect(Date.parse(record.startsAt)).toBe(Date.parse(slot.start));
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Horário reservado!" }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Fazer outro agendamento" }).click();
    await expect(
      page.getByRole("heading", { name: "Escolha o serviço" }),
    ).toBeVisible();
  } finally {
    if (created)
      expect(
        (
          await request.post(base + "/appointments/" + created.id + "/cancel", {
            headers: { Authorization: "Bearer " + owner },
          })
        ).ok(),
      ).toBeTruthy();
  }
});
test("a real competing reservation returns the user to available times", async ({
  page,
  request,
}) => {
  const token = await login(request, "cliente@agendai.example");
  const { slot } = await ready(page, request, 22);
  const headers = { Authorization: "Bearer " + token };
  const other = await request.post(base + "/appointments", {
    headers,
    data: { professionalId: 1, serviceId: 1, startsAt: slot.start },
  });
  expect(other.status()).toBe(201);
  const id = (await other.json()).id;
  try {
    await page.getByRole("button", { name: "Confirmar reserva" }).click();
    await expect(page.getByRole("alert")).toContainText("indisponível");
    await expect(
      page.getByRole("heading", { name: "Escolha dia e horário" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", {
        name: clockTime(slot.start, "America/Sao_Paulo"),
        exact: true,
      }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Continuar" }),
    ).toBeDisabled();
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
