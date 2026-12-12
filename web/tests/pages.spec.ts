import { test, expect } from "@playwright/test";
import { addDays, businessDate } from "../src/api";
if (process.env.E2E_PAGES === "true") {
  test("portfolio demo keeps a booking across reloads and shows it to the team on this browser", async ({
    page,
    baseURL,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("response", (r) => {
      if (r.status() >= 400 || r.url().includes("/api/")) errors.push(r.url());
    });
    const click = async (name: string | RegExp) =>
      page
        .getByRole("button", { name, exact: typeof name === "string" })
        .first()
        .click();
    await page.goto(baseURL!);
    await click(/^Corte .*min/);
    await click("Continuar");
    await click(/Alex/);
    await click("Continuar");
    let date = addDays(businessDate(new Date(), "America/Sao_Paulo"), 6);
    if (new Date(date + "T12:00Z").getUTCDay() === 0) date = addDays(date, 1);
    await page.getByLabel("Escolher outra data").fill(date);
    await click("09:00");
    await click("Continuar");
    await expect(page.getByText(/apenas neste navegador/)).toBeVisible();
    await click("Usar conta de demonstração");
    await click("Confirmar reserva");
    await expect(page.getByText("Horário reservado!")).toBeVisible();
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
