package br.dev.agendai.auth;

import static org.assertj.core.api.Assertions.*;

import java.util.Base64;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

class SigningKeyTest {
  @Test
  void anEphemeralKeyIsOnlyAllowedInLocalDemo() {
    var env = new MockEnvironment();
    var config = new SecurityConfig();
    assertThatThrownBy(() -> config.signingKey("", env)).isInstanceOf(IllegalStateException.class);
    env.setActiveProfiles("demo");
    assertThat(config.signingKey("", env).getEncoded()).hasSize(32);
    env.setActiveProfiles("showcase", "demo");
    assertThatThrownBy(() -> config.signingKey("", env)).isInstanceOf(IllegalStateException.class);
    assertThatThrownBy(() -> config.signingKey("YQ==", env))
        .isInstanceOf(IllegalStateException.class);
    assertThat(
            config.signingKey(Base64.getEncoder().encodeToString(new byte[32]), env).getEncoded())
        .hasSize(32);
  }
}
