import { test, expect } from "@playwright/test";

if (process.env.E2E_SHOWCASE === "true") {
  test("public demo works in under a minute and keeps administrative changes private", async ({
    page,
    request,
  }) => {
    const path = "/api/businesses/barbearia-demo";
    const click = (name: string | RegExp) =>
      page.getByRole("button", { name }).first().click();
    const start = performance.now();
    await page.goto("/");
    await click(/^Corte .*min/);
    await click("Continuar");
    await click(/Alex/);
    await click("Continuar");
    await click("Próximos dias");
    const next = page.getByRole("button", { name: "Ver dia seguinte" });
    const slot = page.locator(".slots button").first();
    await slot.or(next).first().waitFor();
    if (await next.isVisible()) await next.click();
    await slot.click();
    await click("Continuar");
    await expect(page.getByLabel("Senha")).toHaveCount(0);
    await click("Usar conta de demonstração");
    const saved = page.waitForResponse(
      (r) =>
        r.url().endsWith("/appointments") && r.request().method() === "POST",
    );
    await click("Confirmar reserva");
    const result = await saved;
    expect(result.status()).toBe(201);
    const { id } = await result.json();
    const auth = async () => {
      const login = await request.post("/api/auth/login", {
        data: { email: "dono@agendai.example", password: "DemoAgenda2026!" },
      });
      expect(login.ok()).toBeTruthy();
      return { Authorization: "Bearer " + (await login.json()).accessToken };
    };
    try {
      await expect(
        page.getByRole("heading", { name: "Horário reservado!" }),
      ).toBeVisible();
      const total = performance.now() - start;
      console.log("Navigation to visible receipt (ms):", Math.round(total));
      expect(total).toBeLessThan(60000);
      const headers = await auth();
      await page.goto("/painel/barbearia-demo");
      await click("Dono");
      await click("Relatórios");
      await expect(page.locator(".figures")).toBeVisible();
      await expect(page.getByRole("button", { name: "Cadastros" })).toHaveCount(
        0,
      );
      expect(
        (await request.get(path + "/staff/settings", { headers })).status(),
      ).toBe(403);
      for (const route of ["services", "professionals", "time-off", "hours"]) {
        const response = await request.fetch(path + "/staff/" + route, {
          method: route === "hours" ? "PUT" : "POST",
          headers,
          data: {},
        });
        expect(response.status()).toBe(403);
      }
    } finally {
      expect(
        (
          await request.post(path + "/appointments/" + id + "/cancel", {
            headers: await auth(),
          })
        ).ok(),
      ).toBeTruthy();
    }
  });
}
