package br.dev.agendai.auth;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import io.swagger.v3.oas.annotations.enums.SecuritySchemeType;
import io.swagger.v3.oas.annotations.security.SecurityScheme;
import jakarta.servlet.DispatcherType;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.List;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.*;
import org.springframework.core.env.*;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.oauth2.server.resource.web.BearerTokenAuthenticationEntryPoint;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

@Configuration
@SecurityScheme(
    name = "bearer",
    type = SecuritySchemeType.HTTP,
    scheme = "bearer",
    bearerFormat = "JWT")
class SecurityConfig {
  static final String ISSUER = "agendai-api";

  @Bean
  SecretKey signingKey(@Value("${JWT_SECRET_BASE64:}") String configured, Environment env) {
    byte[] bytes;
    if (configured.isBlank() && env.matchesProfiles("demo & !showcase")) {
      bytes = new byte[32];
      new SecureRandom().nextBytes(bytes);
    } else {
      bytes = Base64.getDecoder().decode(configured);
      if (bytes.length < 32)
        throw new IllegalStateException(
            "Configure JWT_SECRET_BASE64 with at least 32 random bytes");
    }
    return new SecretKeySpec(bytes, "HmacSHA256");
  }

  @Bean
  JwtEncoder encoder(SecretKey key) {
    return new NimbusJwtEncoder(new ImmutableSecret<>(key));
  }

  @Bean
  JwtDecoder decoder(SecretKey key) {
    var decoder = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
    decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer(ISSUER));
    return decoder;
  }

  @Bean
  BCryptPasswordEncoder passwords() {
    return new BCryptPasswordEncoder(12);
  }

  @Bean
  SecurityFilterChain security(HttpSecurity http, Environment env) throws Exception {
    String origin = env.getProperty("PUBLIC_WEB_ORIGIN", "");
    if (!origin.isBlank()) {
      var policy = new CorsConfiguration();
      policy.setAllowedOrigins(List.of(origin));
      policy.setAllowedMethods(List.of("GET", "POST", "PATCH", "OPTIONS"));
      policy.setAllowedHeaders(List.of("Authorization", "Content-Type", "Accept"));
      policy.setMaxAge(600L);
      var source = new UrlBasedCorsConfigurationSource();
      source.registerCorsConfiguration("/api/**", policy);
      http.cors(c -> c.configurationSource(source));
    }
    var bearerChallenge = new BearerTokenAuthenticationEntryPoint();
    AuthenticationEntryPoint unauthorized =
        (request, response, error) -> {
          bearerChallenge.commence(request, response, error);
          response.setContentType("application/problem+json");
          var status = org.springframework.http.HttpStatus.valueOf(response.getStatus());
          response
              .getWriter()
              .printf(
                  "{\"type\":\"about:blank\",\"title\":\"%s\",\"status\":%d}",
                  status.getReasonPhrase(), status.value());
        };
    return http.csrf(csrf -> csrf.disable())
        .exceptionHandling(errors -> errors.authenticationEntryPoint(unauthorized))
        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(
            a -> {
              if (env.matchesProfiles("showcase")) {
                a.requestMatchers(
                        HttpMethod.GET,
                        "/api/businesses/*/staff/agenda",
                        "/api/businesses/*/staff/report")
                    .authenticated()
                    .requestMatchers("/api/businesses/*/staff/**")
                    .denyAll();
              }
              a.dispatcherTypeMatchers(DispatcherType.ERROR)
                  .permitAll()
                  .requestMatchers(
                      HttpMethod.GET,
                      "/api/businesses/*/catalog",
                      "/api/businesses/*/availability",
                      "/actuator/health",
                      "/v3/api-docs/**",
                      "/swagger-ui/**",
                      "/swagger-ui.html")
                  .permitAll()
                  .requestMatchers(HttpMethod.POST, "/api/auth/login", "/api/auth/refresh")
                  .permitAll()
                  .anyRequest()
                  .authenticated();
            })
        .oauth2ResourceServer(o -> o.authenticationEntryPoint(unauthorized).jwt(j -> {}))
        .build();
  }
}
