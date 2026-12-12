package br.dev.agendai.staff;

import br.dev.agendai.auth.*;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@SecurityRequirement(name = "bearer")
@RequestMapping("/api/businesses/{slug}/staff")
public class StaffController {
  private final AuthService auth;
  private final JdbcClient db;
  private final DashboardService dashboard;
  private final ManagementService management;

  StaffController(
      AuthService auth, JdbcClient db, DashboardService dashboard, ManagementService management) {
    this.auth = auth;
    this.db = db;
    this.dashboard = dashboard;
    this.management = management;
  }

  record Business(
      long id, String name, String zoneId, int cancellationNoticeMinutes, Long professionalId) {}

  private Business scope(String slug, Jwt jwt, boolean ownerOnly) {
    var actor = auth.account(UUID.fromString(jwt.getSubject()));
    if (!actor.role().equals("owner") && (ownerOnly || !actor.role().equals("professional")))
      throw new ResponseStatusException(HttpStatus.FORBIDDEN);
    return db.sql(
            "SELECT id,name,zone_id,cancellation_notice_minutes FROM business WHERE id=? AND slug=?")
        .params(actor.businessId(), slug)
        .query(
            (rs, row) ->
                new Business(
                    rs.getLong(1),
                    rs.getString(2),
                    rs.getString(3),
                    rs.getInt(4),
                    actor.professionalId()))
        .optional()
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
  }

  @GetMapping("/agenda")
  public DashboardService.Agenda agenda(
      @PathVariable String slug,
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam LocalDate date,
      @RequestParam(defaultValue = "false") boolean week) {
    return dashboard.agenda(scope(slug, jwt, false), date, week);
  }

  @GetMapping("/report")
  public DashboardService.Report report(
      @PathVariable String slug,
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam LocalDate from,
      @RequestParam LocalDate to) {
    return dashboard.report(scope(slug, jwt, true), from, to);
  }

  @GetMapping("/settings")
  public ManagementService.Settings settings(
      @PathVariable String slug, @AuthenticationPrincipal Jwt jwt) {
    return management.settings(scope(slug, jwt, true));
  }

  @PostMapping("/services")
  @ResponseStatus(HttpStatus.CREATED)
  public long service(
      @PathVariable String slug,
      @AuthenticationPrincipal Jwt jwt,
      @RequestBody @Valid ManagementService.NewService body) {
    return management.addService(scope(slug, jwt, true), body);
  }

  @PostMapping("/professionals")
  @ResponseStatus(HttpStatus.CREATED)
  public long professional(
      @PathVariable String slug,
      @AuthenticationPrincipal Jwt jwt,
      @RequestBody @Valid ManagementService.NewProfessional body) {
    return management.addProfessional(scope(slug, jwt, true), body);
  }

  @PutMapping("/hours")
  public boolean hours(
      @PathVariable String slug,
      @AuthenticationPrincipal Jwt jwt,
      @RequestBody @Valid ManagementService.Hours body) {
    management.setHours(scope(slug, jwt, true), body);
    return true;
  }

  @PostMapping("/time-off")
  @ResponseStatus(HttpStatus.CREATED)
  public long timeOff(
      @PathVariable String slug,
      @AuthenticationPrincipal Jwt jwt,
      @RequestBody @Valid ManagementService.Leave body) {
    return management.addLeave(scope(slug, jwt, true), body);
  }
}
