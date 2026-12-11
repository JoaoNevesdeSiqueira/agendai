# Agendaí

A scheduling API for small service businesses. The API exposes a public catalog and available slots. Customers sign in to book and cancel. Staff can manage appointments within their own professional or business scope. The service accounts for appointment length, weekly shifts, breaks, time off and existing bookings. PostgreSQL enforces non-overlapping appointments for each professional. All sample data is fictional.

Start the demo with `docker compose up --build`. Visit [Swagger UI](http://localhost:8080/swagger-ui/index.html), then request the catalog for `barbearia-demo`. Use a professional and a service from the catalog to request availability for a future date. [Português](README.md)

To try the authenticated API in Swagger, call POST /api/auth/login with cliente@agendai.example and the demo password DemoAgenda2026!, then paste the accessToken into Authorize. Access tokens last 15 minutes. Each refresh token can be used once. Demo cancellation requires two hours of notice.
