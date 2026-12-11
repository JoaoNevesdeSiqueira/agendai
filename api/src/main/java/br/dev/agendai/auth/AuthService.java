package br.dev.agendai.auth;

import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AuthService {
  private static final Duration ACCESS_LIFETIME = Duration.ofMinutes(15);
  private final JdbcClient db;
  private final JwtEncoder encoder;
  private final BCryptPasswordEncoder passwords;
  private final Clock clock;
  private final SecureRandom random = new SecureRandom();
  private final String dummyHash;

  AuthService(JdbcClient db, JwtEncoder encoder, BCryptPasswordEncoder passwords, Clock clock) {
    this.db = db;
    this.encoder = encoder;
    this.passwords = passwords;
    this.clock = clock;
    this.dummyHash = passwords.encode(UUID.randomUUID().toString());
  }

  record Credentials(UUID id, String passwordHash) {}

  public record Tokens(
      String tokenType, String accessToken, long expiresIn, String refreshToken, String role) {}

  private ResponseStatusException invalid() {
    return new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid credentials or session");
  }

  public Account account(UUID id) {
    return db.sql("SELECT id,role,business_id,professional_id FROM app_account WHERE id=?")
        .param(id)
        .query(Account.class)
        .optional()
        .orElseThrow(this::invalid);
  }

  @Transactional
  public Tokens login(String email, String password) {
    var match =
        db.sql("SELECT id,password_hash FROM app_account WHERE email=?")
            .param(email.strip().toLowerCase(Locale.ROOT))
            .query(Credentials.class)
            .optional();
    if (password.getBytes(StandardCharsets.UTF_8).length > 72
        || !passwords.matches(password, match.map(Credentials::passwordHash).orElse(dummyHash))
        || match.isEmpty()) throw invalid();
    return issue(account(match.get().id()));
  }

  @Transactional
  public Tokens refresh(String token) {
    UUID id =
        db.sql(
                "DELETE FROM refresh_session WHERE token_hash=? AND expires_at>CURRENT_TIMESTAMP RETURNING account_id")
            .param(hash(token))
            .query(UUID.class)
            .optional()
            .orElseThrow(this::invalid);
    return issue(account(id));
  }

  private Tokens issue(Account user) {
    Instant now = clock.instant();
    var claims =
        JwtClaimsSet.builder()
            .issuer(SecurityConfig.ISSUER)
            .subject(user.id().toString())
            .id(UUID.randomUUID().toString())
            .issuedAt(now)
            .expiresAt(now.plus(ACCESS_LIFETIME))
            .build();
    var header = JwsHeader.with(MacAlgorithm.HS256).build();
    String access = encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
    byte[] bytes = new byte[32];
    random.nextBytes(bytes);
    String refresh = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    db.sql("INSERT INTO refresh_session(token_hash,account_id,expires_at) VALUES(?,?,?)")
        .params(hash(refresh), user.id(), now.plus(Duration.ofDays(7)).atOffset(ZoneOffset.UTC))
        .update();
    return new Tokens("Bearer", access, ACCESS_LIFETIME.toSeconds(), refresh, user.role());
  }

  private static byte[] hash(String value) {
    try {
      return MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException(e);
    }
  }
}
