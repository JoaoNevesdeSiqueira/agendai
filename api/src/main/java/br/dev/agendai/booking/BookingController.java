package br.dev.agendai.booking;

import br.dev.agendai.auth.*;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.net.URI;
import java.time.OffsetDateTime;
import java.util.*;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

@RestController
@SecurityRequirement(name = "bearer")
@RequestMapping("/api/businesses/{slug}/appointments")
public class BookingController {
  public record NewBooking(
      @Positive long professionalId, @Positive long serviceId, @NotNull OffsetDateTime startsAt) {}

  public record StatusChange(
      @NotBlank @Pattern(regexp = "confirmed|completed|no_show") String status) {}

  private final BookingService bookings;
  private final AuthService auth;

  BookingController(BookingService bookings, AuthService auth) {
    this.bookings = bookings;
    this.auth = auth;
  }

  private Account actor(Jwt token) {
    return auth.account(UUID.fromString(token.getSubject()));
  }

  @PostMapping
  public ResponseEntity<BookingService.Booking> create(
      @PathVariable String slug,
      @AuthenticationPrincipal Jwt token,
      @RequestBody @Valid NewBooking body) {
    var booking =
        bookings.create(
            slug, actor(token), body.professionalId(), body.serviceId(), body.startsAt());
    URI location =
        ServletUriComponentsBuilder.fromCurrentRequestUri()
            .path("/{id}")
            .buildAndExpand(booking.id())
            .toUri();
    return ResponseEntity.created(location).body(booking);
  }

  @GetMapping
  public List<BookingService.Booking> list(
      @PathVariable String slug,
      @AuthenticationPrincipal Jwt token,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int limit,
      @RequestParam(defaultValue = "0") @Min(0) int offset) {
    return bookings.list(slug, actor(token), limit, offset);
  }

  @GetMapping("/{id}")
  public BookingService.Booking get(
      @PathVariable String slug, @PathVariable long id, @AuthenticationPrincipal Jwt token) {
    return bookings.get(slug, actor(token), id);
  }

  @PostMapping("/{id}/cancel")
  public BookingService.Booking cancel(
      @PathVariable String slug, @PathVariable long id, @AuthenticationPrincipal Jwt token) {
    return bookings.change(slug, actor(token), id, "cancelled");
  }

  @PatchMapping("/{id}/status")
  public BookingService.Booking update(
      @PathVariable String slug,
      @PathVariable long id,
      @AuthenticationPrincipal Jwt token,
      @Valid @RequestBody StatusChange body) {
    return bookings.change(slug, actor(token), id, body.status());
  }
}
