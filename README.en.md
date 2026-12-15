# ![Agendaí](docs/img/cover-en.svg)

**[Try the live demo](https://joaonevesdesiqueira.github.io/agendai/)** · [Staff dashboard](https://joaonevesdesiqueira.github.io/agendai/#/painel/barbearia-demo)

The demo opens in the browser without waiting for the server. Book a slot with sample data, then select **Ver na agenda da equipe** to check the appointment in the staff view. Bookings stay in this browser.

Select **Usar API Java** for the [shared demo](https://joaonevesdesiqueira.github.io/agendai/?online=1) with Spring Boot on Render and PostgreSQL on Neon. Startup can take over a minute. Use fictional data only. The two modes keep separate bookings.

[Local verification](docs/VALIDACAO.md) · [Deployment guide](docs/PUBLICACAO.md) · [Changelog](CHANGELOG.md)

The local `demo` profile supports all three roles. The optional server-side `showcase` profile requires a signing key, disables Swagger and blocks changes to staff, services, working hours and leave. Use fictional data in an isolated database because visitors to that server share accounts and bookings.

The [staff dashboard](http://127.0.0.1:5173/painel/barbearia-demo) includes two demo accounts. Select **Profissional** to manage your own appointments by day or week. Select **Dono** for the team schedule, service and staff registration, working hours, breaks and days off. **Relatórios** shows revenue from completed visits at their original booking prices, top services by volume and the no-show rate. Only completed visits and no-shows enter the rate. Dates use the business time zone. [Dashboard screenshot](docs/img/relatorios.png)

Open the [mobile booking flow](http://127.0.0.1:5173/agendar/barbearia-demo) after starting Compose. Choose a service, professional, date and time. Select **Usar conta de demonstração** and **Confirmar reserva** to receive a booking reference. In `web/`, run `pnpm check` to build and verify the UI and `pnpm e2e` to test against the demo API.

A scheduling API for small service businesses. The API exposes a public catalog and available slots. Customers sign in to book and cancel. Staff can manage appointments within their own professional or business scope. The service accounts for appointment length, weekly shifts, breaks, time off and existing bookings. PostgreSQL enforces non-overlapping appointments for each professional. All sample data is fictional.

Start the demo with `docker compose up --build`. Visit [Swagger UI](http://localhost:8080/swagger-ui/index.html), then request the catalog for `barbearia-demo`. Use a professional and a service from the catalog to request availability for a future date. [Português](README.md)

To try the authenticated API in Swagger, call POST /api/auth/login with cliente@agendai.example and the demo password DemoAgenda2026!, then paste the accessToken into Authorize. Access tokens last 15 minutes. Each refresh token can be used once. Demo cancellation requires two hours of notice.
