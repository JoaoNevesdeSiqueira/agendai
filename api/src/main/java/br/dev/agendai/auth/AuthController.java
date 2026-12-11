package br.dev.agendai.auth;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
  public record Login(
      @NotBlank @Email @Size(max = 254) String email, @NotBlank @Size(max = 72) String password) {}

  public record Refresh(@NotBlank @Size(max = 128) String refreshToken) {}

  private final AuthService auth;

  AuthController(AuthService auth) {
    this.auth = auth;
  }

  @PostMapping("/login")
  public ResponseEntity<AuthService.Tokens> login(@Valid @RequestBody Login body) {
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(auth.login(body.email(), body.password()));
  }

  @PostMapping("/refresh")
  public ResponseEntity<AuthService.Tokens> refresh(@Valid @RequestBody Refresh body) {
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(auth.refresh(body.refreshToken()));
  }
}
