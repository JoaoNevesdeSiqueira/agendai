package br.dev.agendai.scheduling;

import java.net.URI;
import java.net.http.*;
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
abstract class ApiIntegrationSupport {
  static final String SCHEMA = "test_" + UUID.randomUUID().toString().replace("-", "");
  static PostgreSQLContainer container;

  @DynamicPropertySource
  static void database(DynamicPropertyRegistry registry) {
    registry.add("PUBLIC_WEB_ORIGIN", () -> "https://agenda.example");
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
}
