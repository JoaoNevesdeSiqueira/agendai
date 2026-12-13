package br.dev.agendai.scheduling;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.*;
import java.time.*;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import tools.jackson.databind.JsonNode;

class BookingApiTest extends ApiIntegrationSupport {
  @Autowired JwtEncoder jwtEncoder;

  @Test
  void browserPreflightAllowsOnlyTheConfiguredOrigin() throws Exception {
    for (String origin : List.of("https://agenda.example", "https://other.example")) {
      var preflight =
          HttpRequest.newBuilder(
                  URI.create("http://127.0.0.1:" + port + path + "/appointments/1/status"))
              .header("Origin", origin)
              .header("Access-Control-Request-Method", "PATCH")
              .header("Access-Control-Request-Headers", "authorization,content-type")
              .method("OPTIONS", HttpRequest.BodyPublishers.noBody())
              .build();
      var result = client.send(preflight, HttpResponse.BodyHandlers.ofString());
      var allowed = result.headers().firstValue("Access-Control-Allow-Origin");
      if (origin.equals("https://agenda.example")) {
        assertThat(result.statusCode()).isEqualTo(200);
        assertThat(allowed).contains(origin);
      } else {
        assertThat(result.statusCode()).isEqualTo(403);
        assertThat(allowed).isEmpty();
      }
    }
  }

  @Test
  void expiredAccessAndRefreshAreRejected() throws Exception {
    var old = Instant.now().minusSeconds(3600);
    var claims =
        JwtClaimsSet.builder()
            .issuer("agendai-api")
            .subject(UUID.randomUUID().toString())
            .issuedAt(old.minusSeconds(900))
            .expiresAt(old)
            .build();
    var header = JwsHeader.with(MacAlgorithm.HS256).build();
    var expired = jwtEncoder.encode(JwtEncoderParameters.from(header, claims));
    var denied = request("GET", appointments, expired.getTokenValue(), null);
    assertThat(denied.statusCode()).isEqualTo(401);
    assertThat(json.readTree(denied.body()).get("status").asInt()).isEqualTo(401);
    var tokens = login("sam");
    db.sql(
            "UPDATE refresh_session SET expires_at=now()-interval '1 second' WHERE account_id=(SELECT id FROM app_account WHERE email='sam@agendai.example')")
        .update();
    assertThat(
            request(
                    "POST",
                    "/api/auth/refresh",
                    null,
                    Map.of("refreshToken", tokens.get("refreshToken").asString()))
                .statusCode())
        .isEqualTo(401);
  }

  static final String PASSWORD = "DemoAgenda2026!";
  final String appointments = path + "/appointments";
  final String staffPath = path + "/staff";

  @Test
  void staffPermissionsApplyToEveryReadAndWrite() throws Exception {
    String pro = token("alex"), customer = token("cliente"), external = token("outrodono");
    String agenda = staffPath + "/agenda?date=2098-01-01";
    assertThat(get(agenda).statusCode()).isEqualTo(401);
    assertThat(request("GET", agenda, customer, null).statusCode()).isEqualTo(403);
    assertThat(request("GET", agenda, external, null).statusCode()).isEqualTo(404);
    for (String user : List.of(customer, pro)) {
      assertThat(
              request("GET", staffPath + "/report?from=2025-01-01&to=2025-01-02", user, null)
                  .statusCode())
          .isEqualTo(403);
      assertThat(request("GET", staffPath + "/settings", user, null).statusCode()).isEqualTo(403);
      assertThat(
              request(
                      "POST",
                      staffPath + "/services",
                      user,
                      Map.of(
                          "name", "Test", "minutes", 15, "price", 10, "professionals", List.of(1)))
                  .statusCode())
          .isEqualTo(403);
    }
  }

  @Test
  void reportsUseLocalMidnightHistoricalPricesAndFinalOutcomes() throws Exception {
    var owner = token("dono");
    db.sql(
            """
      INSERT INTO appointment(business_id,professional_id,service_id,customer_ref,starts_at,ends_at,booked_price,status)
      SELECT 1,1,v.service,id,v.start_time,v.start_time+interval '30 minutes',v.price,v.status
      FROM app_account CROSS JOIN (VALUES
        (1,timestamptz '2024-01-10 02:30Z',999,'completed'),
        (1,timestamptz '2024-01-10 03:00Z',31.25,'completed'),
        (1,timestamptz '2024-01-10 04:00Z',999,'no_show'),
        (2,timestamptz '2024-01-10 05:00Z',999,'cancelled'),
        (1,timestamptz '2024-01-10 06:00Z',999,'confirmed'),
        (2,timestamptz '2024-01-11 18:00Z',64.50,'completed'),
        (1,timestamptz '2024-01-12 02:30Z',31.25,'completed'),
        (1,timestamptz '2024-01-12 03:00Z',999,'completed')
      ) v(service,start_time,price,status) WHERE email='cliente@agendai.example'
      """)
        .update();
    var url = staffPath + "/report?from=2024-01-10&to=";
    var result = request("GET", url + "2024-01-11", owner, null);
    assertThat(result.statusCode()).isEqualTo(200);
    var report = json.readTree(result.body());
    assertThat(report.get("revenue").decimalValue()).isEqualByComparingTo("127.00");
    assertThat(report.get("absenceRate").asDouble()).isEqualTo(25);
    assertThat(report.get("completed").asInt()).isEqualTo(3);
    assertThat(report.get("services").get(0).get("count").asInt()).isEqualTo(2);
    assertThat(report.get("days").get(1).get("revenue").decimalValue())
        .isEqualByComparingTo("95.75");
    assertThat(request("GET", url + "2024-01-09", owner, null).statusCode()).isEqualTo(400);
    assertThat(request("GET", url + "2026-01-01", owner, null).statusCode()).isEqualTo(400);
    var empty =
        json.readTree(
            request("GET", staffPath + "/report?from=2024-02-01&to=2024-02-01", owner, null)
                .body());
    assertThat(empty.get("absenceRate").asDouble()).isZero();
    assertThat(empty.get("services").size()).isZero();
    var day = staffPath + "/agenda?date=2024-01-10";
    assertThat(json.readTree(request("GET", day, token("sam"), null).body()).get("visits").size())
        .isZero();
    assertThat(json.readTree(request("GET", day, token("alex"), null).body()).get("visits").size())
        .isEqualTo(4);
    var week = json.readTree(request("GET", day + "&week=true", owner, null).body());
    assertThat(week.get("from").asString()).isEqualTo("2024-01-08");
    assertThat(week.get("to").asString()).isEqualTo("2024-01-14");
    assertThat(week.get("visits").size()).isEqualTo(8);
  }

  @Test
  void registrationPublishesAnOfferingWithBreaksAndLeave() throws Exception {
    String owner = token("dono");
    var body =
        Map.of(
            "name",
            "Lee",
            "email",
            "lee@agendai.example",
            "password",
            PASSWORD,
            "services",
            List.of(1));
    var response = request("POST", staffPath + "/professionals", owner, body);
    assertThat(response.statusCode()).isEqualTo(201);
    long pro = Long.parseLong(response.body());
    assertThat(login("lee").get("role").asString()).isEqualTo("professional");
    assertThat(request("POST", staffPath + "/professionals", owner, body).statusCode())
        .isEqualTo(409);
    var service =
        request(
            "POST",
            staffPath + "/services",
            owner,
            Map.of("name", "Beard", "minutes", 30, "price", 25, "professionals", List.of(pro)));
    assertThat(service.statusCode()).isEqualTo(201);
    long id = Long.parseLong(service.body());
    var shift = Map.of("opens", "09:00", "closes", "09:30");
    var hours = staffPath + "/hours";
    assertThat(
            request(
                    "PUT",
                    hours,
                    owner,
                    Map.of(
                        "professionalId",
                        pro,
                        "weekdays",
                        List.of(1),
                        "shifts",
                        List.of(shift, shift)))
                .statusCode())
        .isEqualTo(400);
    assertThat(
            request(
                    "PUT",
                    hours,
                    owner,
                    Map.of(
                        "professionalId",
                        pro,
                        "weekdays",
                        List.of(1),
                        "shifts",
                        List.of(shift, Map.of("opens", "11:00", "closes", "11:30"))))
                .statusCode())
        .isEqualTo(200);
    var slots = path + "/availability?date=2099-01-05&professionalId=" + pro + "&serviceId=" + id;
    assertThat(json.readTree(get(slots).body()).get("slots").size()).isEqualTo(2);
    assertThat(
            request(
                    "POST",
                    staffPath + "/time-off",
                    owner,
                    Map.of("professionalId", pro, "from", "2099-01-05", "to", "2099-01-05"))
                .statusCode())
        .isEqualTo(201);
    assertThat(json.readTree(get(slots).body()).get("slots").size()).isZero();
    var settings = request("GET", staffPath + "/settings", owner, null);
    assertThat(settings.statusCode()).isEqualTo(200);
    assertThat(settings.body()).contains("Lee", "Beard", "2099-01-05");
    db.sql("DELETE FROM time_off WHERE professional_id=?").param(pro).update();
    db.sql("DELETE FROM working_period WHERE professional_id=?").param(pro).update();
    db.sql("DELETE FROM offering WHERE professional_id=?").param(pro).update();
    db.sql("DELETE FROM service WHERE id=?").param(id).update();
    db.sql("DELETE FROM app_account WHERE professional_id=?").param(pro).update();
    db.sql("DELETE FROM professional WHERE id=?").param(pro).update();
  }

  @Test
  void changedHoursAndLeaveCannotDisplaceReservations() throws Exception {
    String owner = token("dono");
    createdId(token("cliente"), "2099-03-02T12:00:00Z");
    assertThat(
            request(
                    "POST",
                    staffPath + "/time-off",
                    owner,
                    Map.of("professionalId", 1, "from", "2099-03-02", "to", "2099-03-02"))
                .statusCode())
        .isEqualTo(409);
    assertThat(
            request(
                    "PUT",
                    staffPath + "/hours",
                    owner,
                    Map.of("professionalId", 1, "weekdays", List.of(1), "shifts", List.of()))
                .statusCode())
        .isEqualTo(409);
    assertThat(
            db.sql("SELECT count(*) FROM working_period WHERE professional_id=1 AND weekday=1")
                .query(Integer.class)
                .single())
        .isEqualTo(2);
  }

  @BeforeAll
  static void additionalAccounts(@Autowired JdbcClient db) {
    db.sql("INSERT INTO business(slug,name,zone_id) VALUES ('studio','Studio','UTC')").update();
    db.sql(
            "INSERT INTO professional(business_id,name) SELECT id,'Sam' FROM business WHERE slug='barbearia-demo'")
        .update();
    db.sql(
            """
            INSERT INTO app_account(email,password_hash,role,business_id,professional_id)
            SELECT 'outro@agendai.example',password_hash,'customer',NULL::bigint,NULL::bigint FROM app_account WHERE role='customer'
            UNION ALL SELECT 'outrodono@agendai.example',a.password_hash,'owner',b.id,NULL FROM app_account a,business b WHERE a.role='owner' AND b.slug='studio'
            UNION ALL SELECT 'sam@agendai.example',a.password_hash,'professional',p.business_id,p.id FROM app_account a,professional p WHERE a.role='professional' AND p.name='Sam'
            """)
        .update();
  }

  HttpResponse<String> request(String method, String url, String token, Object body)
      throws Exception {
    var builder = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + url));
    if (token != null) builder.header("Authorization", "Bearer " + token);
    if (body != null) builder.header("Content-Type", "application/json");
    builder.method(
        method,
        body == null
            ? HttpRequest.BodyPublishers.noBody()
            : HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)));
    return client.send(builder.build(), HttpResponse.BodyHandlers.ofString());
  }

  JsonNode login(String user) throws Exception {
    var result =
        request(
            "POST",
            "/api/auth/login",
            null,
            Map.of("email", user + "@agendai.example", "password", PASSWORD));
    assertThat(result.statusCode()).isEqualTo(200);
    assertThat(result.headers().firstValue("cache-control")).contains("no-store");
    return json.readTree(result.body());
  }

  String token(String user) throws Exception {
    return login(user).get("accessToken").asString();
  }

  HttpResponse<String> reserve(String token, String start) throws Exception {
    return request(
        "POST",
        appointments,
        token,
        Map.of("professionalId", 1, "serviceId", 1, "startsAt", start));
  }

  long createdId(String token, String start) throws Exception {
    var response = reserve(token, start);
    assertThat(response.statusCode()).isEqualTo(201);
    var booking = json.readTree(response.body());
    long id = booking.get("id").asLong();
    assertThat(response.headers().firstValue("location").orElseThrow())
        .endsWith("/appointments/" + id);
    assertThat(booking.get("status").asString()).isEqualTo("scheduled");
    assertThat(booking.get("bookedPrice").decimalValue()).isEqualByComparingTo("45");
    return id;
  }

  @Test
  void requiresCredentialsAndRotatesEachRefreshTokenOnce() throws Exception {
    assertThat(request("GET", appointments, null, null).statusCode()).isEqualTo(401);
    assertThat(request("GET", appointments, "invalid", null).statusCode()).isEqualTo(401);
    assertThat(
            request(
                    "POST",
                    "/api/auth/login",
                    null,
                    Map.of("email", "cliente@agendai.example", "password", "wrong"))
                .statusCode())
        .isEqualTo(401);
    var old = login("cliente");
    assertThat(old.get("role").asString()).isEqualTo("customer");
    var refresh = Map.of("refreshToken", old.get("refreshToken").asString());
    var renewed = request("POST", "/api/auth/refresh", null, refresh);
    assertThat(renewed.statusCode()).isEqualTo(200);
    var fresh = json.readTree(renewed.body());
    assertThat(fresh.get("refreshToken")).isNotEqualTo(old.get("refreshToken"));
    assertThat(request("GET", appointments, fresh.get("accessToken").asString(), null).statusCode())
        .isEqualTo(200);
    assertThat(request("POST", "/api/auth/refresh", null, refresh).statusCode()).isEqualTo(401);
  }

  @Test
  void ownersAndProfessionalsCanOnlyManageTheirOwnScope() throws Exception {
    String customer = token("cliente"),
        pro = token("alex"),
        owner = token("dono"),
        other = token("outro");
    String staff = token("sam"), external = token("outrodono");
    var id = createdId(customer, "2099-01-12T12:00:00Z");
    String item = appointments + "/" + id;
    for (var outsider : List.of(other, staff, external)) {
      assertThat(request("GET", item, outsider, null).statusCode()).isEqualTo(404);
      assertThat(request("POST", item + "/cancel", outsider, null).statusCode()).isEqualTo(404);
    }
    assertThat(json.readTree(request("GET", appointments, staff, null).body()).size()).isZero();
    assertThat(request("GET", appointments, external, null).statusCode()).isEqualTo(404);
    for (var insider : List.of(customer, pro, owner))
      assertThat(request("GET", item, insider, null).statusCode()).isEqualTo(200);
    assertThat(reserve(owner, "2099-01-12T13:00:00Z").statusCode()).isEqualTo(403);
    assertThat(reserve(pro, "2099-01-12T13:00:00Z").statusCode()).isEqualTo(403);
    var confirmed = Map.of("status", "confirmed");
    assertThat(request("PATCH", item + "/status", customer, confirmed).statusCode()).isEqualTo(403);
    assertThat(request("PATCH", item + "/status", pro, confirmed).statusCode()).isEqualTo(200);
    assertThat(
            request("PATCH", item + "/status", owner, Map.of("status", "completed")).statusCode())
        .isEqualTo(409);
    assertThat(request("POST", item + "/cancel", owner, null).statusCode()).isEqualTo(200);
    assertThat(request("PATCH", item + "/status", pro, confirmed).statusCode()).isEqualTo(409);
  }

  @Test
  void cancellationReleasesSlotAndRespectsBusinessNotice() throws Exception {
    var customer = token("cliente");
    String start = "2099-01-19T12:00:00Z";
    long id = createdId(customer, start);
    assertThat(reserve(customer, start).statusCode()).isEqualTo(409);
    String cancel = appointments + "/" + id + "/cancel";
    assertThat(request("POST", cancel, customer, null).statusCode()).isEqualTo(200);
    assertThat(request("POST", cancel, customer, null).statusCode()).isEqualTo(200);
    long replacement = createdId(customer, start);
    db.sql(
            "UPDATE appointment SET starts_at=now()+interval '1 hour',ends_at=now()+interval '90 minutes' WHERE id=?")
        .param(replacement)
        .update();
    assertThat(
            request("POST", appointments + "/" + replacement + "/cancel", customer, null)
                .statusCode())
        .isEqualTo(409);
  }

  @Test
  void refusesOffGridAndOutOfHoursRequests() throws Exception {
    var customer = token("cliente");
    for (var start :
        List.of("2099-01-26T12:08:00Z", "2099-01-26T15:00:00Z", "2020-01-01T12:00:00Z")) {
      assertThat(reserve(customer, start).statusCode()).isEqualTo(409);
    }
    assertThat(request("POST", appointments, customer, Map.of("professionalId", 1)).statusCode())
        .isEqualTo(400);
  }

  @Test
  void simultaneousCustomersReceiveCreatedAndConflict() throws Exception {
    var a = token("cliente");
    var b = token("outro");
    var barrier = new CyclicBarrier(2);
    String start = "2099-02-02T12:00:00Z";
    try (var executor = Executors.newFixedThreadPool(2)) {
      var first =
          executor.submit(
              () -> {
                barrier.await(5, TimeUnit.SECONDS);
                return reserve(a, start).statusCode();
              });
      var second =
          executor.submit(
              () -> {
                barrier.await(5, TimeUnit.SECONDS);
                return reserve(b, start).statusCode();
              });
      assertThat(List.of(first.get(10, TimeUnit.SECONDS), second.get(10, TimeUnit.SECONDS)))
          .containsExactlyInAnyOrder(201, 409);
    }
    assertThat(
            db.sql(
                    "SELECT count(*) FROM appointment WHERE starts_at=CAST(? AS timestamptz) AND status='scheduled'")
                .param(start)
                .query(Integer.class)
                .single())
        .isOne();
  }

  @Test
  void pastConfirmedAppointmentsCanBeCompletedAndScheduledOnesMarkedAbsent() throws Exception {
    var customer = token("cliente");
    var owner = token("dono");
    for (var target : List.of("completed", "no_show")) {
      long id = createdId(customer, "2099-02-09T12:00:00Z");
      String status = target.equals("completed") ? "confirmed" : "scheduled";
      String initial = target.equals("completed") ? "2020-01-01T12:00Z" : "2020-01-02T12:00Z";
      db.sql(
              "UPDATE appointment SET starts_at=CAST(? AS timestamptz),ends_at=CAST(? AS timestamptz)+interval '30 minutes',status=? WHERE id=?")
          .params(initial, initial, status, id)
          .update();
      var result =
          request("PATCH", appointments + "/" + id + "/status", owner, Map.of("status", target));
      assertThat(result.statusCode()).isEqualTo(200);
      assertThat(json.readTree(result.body()).get("status").asString()).isEqualTo(target);
      assertThat(request("POST", appointments + "/" + id + "/cancel", customer, null).statusCode())
          .isEqualTo(409);
    }
  }
}
