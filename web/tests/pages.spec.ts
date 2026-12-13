import { test, expect } from "@playwright/test";
import { addDays, businessDate } from "../src/api";
if (process.env.E2E_PAGES === "true") {
  const origin = process.env.E2E_API_ORIGIN;
  if (origin) {
    test("lets a visitor opt into an isolated demo if the API is unavailable", async ({
      page,
      baseURL,
    }) => {
      await page.route(origin + "/api/**", (route) => route.abort());
      await page.goto(baseURL! + "#/painel/barbearia-demo");
      await page
        .getByRole("link", { name: "Simular apenas neste navegador" })
        .click();
      await expect(page.getByText("Simulação local")).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Profissional" }),
      ).toBeVisible();
    });
  }
  test("portfolio demo keeps a booking across reloads and shows it to the team", async ({
    page,
    baseURL,
  }) => {
    const errors: string[] = [];
    const writes: number[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("response", (r) => {
      const url = new URL(r.url());
      if (
        r.status() >= 400 ||
        (url.pathname.startsWith("/api/") && url.origin !== origin)
      )
        errors.push(r.url());
      if (
        url.pathname.endsWith("/appointments") &&
        r.request().method() === "POST"
      )
        writes.push(r.status());
    });
    const click = async (name: string | RegExp) =>
      page
        .getByRole("button", { name, exact: typeof name === "string" })
        .first()
        .click();
    await page.goto(origin ? baseURL! : baseURL! + "?local=1");
    await click(/^Corte .*min/);
    await click("Continuar");
    await click(/Alex/);
    await click("Continuar");
    let date = addDays(businessDate(new Date(), "America/Sao_Paulo"), 6);
    if (new Date(date + "T12:00Z").getUTCDay() === 0) date = addDays(date, 1);
    await page.getByLabel("Escolher outra data").fill(date);
    await page.locator(".slots button").first().click();
    await click("Continuar");
    await expect(
      page.getByText(
        origin ? /reservas compartilhadas/ : /apenas neste navegador/,
      ),
    ).toBeVisible();
    await click("Usar conta de demonstração");
    await click("Confirmar reserva");
    await expect(page.getByText("Horário reservado!")).toBeVisible();
    expect(writes).toEqual(origin ? [201] : []);
    const id = await page.locator(".receipt .kicker").textContent();
    await page.reload();
    await expect(page.getByText(id!, { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Ver na agenda da equipe" }).click();
    await click("Profissional");
    await expect(page.getByLabel("Data da agenda")).toHaveValue(date);
    const row = page
      .locator(".visitRow")
      .filter({ hasText: id!.split("#")[1] + " ·" });
    await row.click();
    await click("Confirmar presença");
    await click("Confirmar alteração");
    await expect(row).toContainText("Confirmado");
    await click("Sair");
    await click("Dono");
    await click("Semana");
    await expect(row).toContainText("Confirmado");
    await row.click();
    await click("Cancelar reserva");
    await click("Confirmar alteração");
    await expect(row).toContainText("Cancelado");
    await click("Relatórios");
    await expect(page.locator(".bars button")).toHaveCount(7);
    await expect(page.locator(".sales li")).toHaveCount(2);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(errors).toEqual([]);
  });
}
