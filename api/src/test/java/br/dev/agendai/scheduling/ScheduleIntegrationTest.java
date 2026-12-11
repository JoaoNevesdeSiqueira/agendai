package br.dev.agendai.scheduling;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.*;
import java.sql.SQLException;
import java.util.*;
import java.util.concurrent.*;
import javax.sql.DataSource;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("demo")
class ScheduleIntegrationTest {
  static final String SCHEMA = "test_" + UUID.randomUUID().toString().replace("-", "");
  static PostgreSQLContainer container;

  @DynamicPropertySource
  static void database(DynamicPropertyRegistry registry) {
    String jdbc = System.getenv("TEST_DB_URL");
    String user = System.getenv("TEST_DB_USER");
    String password = System.getenv("TEST_DB_PASSWORD");
    if (jdbc == null) {
      container = new PostgreSQLContainer("postgres:18.7");
      container.start();
      jdbc = container.getJdbcUrl();
      user = container.getUsername();
      password = container.getPassword();
    }
    final String url =
        jdbc + (jdbc.contains("?") ? "&" : "?") + "currentSchema=" + SCHEMA + ",public";
    final String username = user, secret = password;
    registry.add("spring.datasource.url", () -> url);
    registry.add("spring.datasource.username", () -> username);
    registry.add("spring.datasource.password", () -> secret);
    registry.add("spring.flyway.schemas", () -> SCHEMA);
  }

  @LocalServerPort int port;
  @Autowired JdbcClient db;
  @Autowired DataSource dataSource;
  final HttpClient client = HttpClient.newHttpClient();
  final JsonMapper json = JsonMapper.builder().build();
  final String path = "/api/businesses/barbearia-demo";

  HttpResponse<String> get(String suffix) throws Exception {
    var request =
        HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + suffix)).GET().build();
    return client.send(request, HttpResponse.BodyHandlers.ofString());
  }

  @Test
  void catalogAndSwaggerDescribeThePublicApi() throws Exception {
    var catalog = get(path + "/catalog");
    assertThat(catalog.statusCode()).isEqualTo(200);
    var body = json.readTree(catalog.body());
    assertThat(body.get("zoneId").asString()).isEqualTo("America/Sao_Paulo");
    assertThat(body.get("offerings").size()).isEqualTo(2);
    assertThat(get("/v3/api-docs").body()).contains("/api/businesses/{slug}/availability");
    assertThat(get("/actuator/health").statusCode()).isEqualTo(200);
  }

  @Test
  void availableSlotsRespectTimeOffExistingBookingsAndCancellation() throws Exception {
    // Monday in the business zone. São Paulo's local 09:00 corresponds to 12:00Z.
    db.sql(
            "INSERT INTO time_off(professional_id,starts_at,ends_at) VALUES (1,'2099-01-05 12:00Z','2099-01-05 13:00Z')")
        .update();
    db.sql(insertBooking("2099-01-05 13:00Z", "2099-01-05 14:00Z", "confirmed")).update();
    db.sql(insertBooking("2099-01-05 14:00Z", "2099-01-05 15:00Z", "cancelled")).update();
    var result = get(path + "/availability?professionalId=1&serviceId=2&date=2099-01-05");
    assertThat(result.statusCode()).isEqualTo(200);
    var slots = json.readTree(result.body()).get("slots");
    assertThat(slots.get(0).get("start").asString()).isEqualTo("2099-01-05T14:00:00Z");
    assertThat(slots.get(1).get("start").asString()).isEqualTo("2099-01-05T16:00:00Z");
    assertThat(slots.get(slots.size() - 1).get("end").asString()).isEqualTo("2099-01-05T21:00:00Z");
    assertThat(slots.size()).isEqualTo(18);
  }

  @Test
  void closedDayUnknownOfferingAndInvalidDateAreDistinct() throws Exception {
    var query = "/availability?professionalId=1&serviceId=1&date=";
    assertThat(json.readTree(get(path + query + "2099-01-04").body()).get("slots").size()).isZero();
    assertThat(get(path + query + "not-a-date").statusCode()).isEqualTo(400);
    assertThat(
            get(path + "/availability?professionalId=1&serviceId=999&date=2099-01-05").statusCode())
        .isEqualTo(404);
    assertThat(get("/api/businesses/missing/catalog").statusCode()).isEqualTo(404);
  }

  private static String insertBooking(String start, String end, String status) {
    return "INSERT INTO appointment(business_id,professional_id,service_id,customer_ref,starts_at,ends_at,booked_price,status) "
        + "VALUES (1,1,2,gen_random_uuid(),'"
        + start
        + "','"
        + end
        + "',70,'"
        + status
        + "')";
  }

  @Test
  void twoSimultaneousInsertsCannotBothReserveTheSameInterval() throws Exception {
    var appointment = insertBooking("2099-01-06 12:00Z", "2099-01-06 13:00Z", "scheduled");
    try (var workers = Executors.newSingleThreadExecutor();
        var first = dataSource.getConnection();
        var insert = first.createStatement()) {
      first.setAutoCommit(false);
      insert.executeUpdate(appointment);
      var contenderPid = new CompletableFuture<Integer>();
      var contender =
          workers.submit(
              () -> {
                try (var other = dataSource.getConnection();
                    var stmt = other.createStatement()) {
                  stmt.setQueryTimeout(15);
                  try (var rs = stmt.executeQuery("SELECT pg_backend_pid()")) {
                    rs.next();
                    contenderPid.complete(rs.getInt(1));
                  }
                  try {
                    stmt.executeUpdate(appointment);
                    return "committed";
                  } catch (SQLException error) {
                    return error.getSQLState();
                  }
                }
              });
      // Observe both transactions contending for the slot before committing the first.
      int pid = contenderPid.get(5, TimeUnit.SECONDS);
      long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(8);
      boolean blocked = false;
      while (!blocked && System.nanoTime() < deadline) {
        blocked =
            db.sql("SELECT cardinality(pg_blocking_pids(?)) > 0")
                .param(pid)
                .query(Boolean.class)
                .single();
        if (!blocked) Thread.sleep(10);
      }
      assertThat(blocked).isTrue();
      first.commit();
      assertThat(contender.get(5, TimeUnit.SECONDS)).isEqualTo("23P01");
    }
    assertThat(
            db.sql("SELECT count(*) FROM appointment WHERE starts_at='2099-01-06 12:00Z'")
                .query(Integer.class)
                .single())
        .isOne();
  }
}
