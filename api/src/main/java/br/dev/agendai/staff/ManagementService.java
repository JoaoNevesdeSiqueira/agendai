package br.dev.agendai.staff;

import br.dev.agendai.staff.StaffController.Business;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.*;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ManagementService {
  private final JdbcClient db;
  private final BCryptPasswordEncoder passwords;

  ManagementService(JdbcClient db, BCryptPasswordEncoder passwords) {
    this.db = db;
    this.passwords = passwords;
  }

  public record Item(long id, String name) {}

  public record Period(long professionalId, int weekday, LocalTime opens, LocalTime closes) {}

  public record Leave(
      @Positive long professionalId, @NotNull LocalDate from, @NotNull LocalDate to) {}

  public record Settings(
      List<Item> professionals, List<Item> services, List<Period> periods, List<Leave> leaves) {}

  public record NewService(
      @NotBlank @Size(max = 100) String name,
      @Min(1) @Max(1440) int minutes,
      @NotNull @DecimalMin("0") @Digits(integer = 10, fraction = 2) BigDecimal price,
      @NotEmpty Set<@NotNull @Positive Long> professionals) {}

  public record NewProfessional(
      @NotBlank @Size(max = 100) String name,
      @NotBlank @Email @Size(max = 254) String email,
      @NotBlank @Size(min = 10, max = 72) String password,
      @NotEmpty Set<@NotNull @Positive Long> services) {}

  public record Shift(@NotNull LocalTime opens, @NotNull LocalTime closes) {}

  public record Hours(
      @Positive long professionalId,
      @NotEmpty Set<@NotNull @Min(1) @Max(7) Integer> weekdays,
      @NotNull @Size(max = 8) List<@Valid @NotNull Shift> shifts) {}

  private static ResponseStatusException invalid() {
    return new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid settings");
  }

  private static ResponseStatusException conflict() {
    return new ResponseStatusException(HttpStatus.CONFLICT, "Conflicting record");
  }

  @Transactional(readOnly = true)
  public Settings settings(Business b) {
    var pros =
        db.sql("SELECT id,name FROM professional WHERE business_id=? ORDER BY name,id")
            .param(b.id())
            .query(Item.class)
            .list();
    var services =
        db.sql("SELECT id,name FROM service WHERE business_id=? ORDER BY name,id")
            .param(b.id())
            .query(Item.class)
            .list();
    var periods =
        db.sql(
                """
      SELECT w.professional_id,w.weekday,w.opens,w.closes FROM working_period w JOIN professional p ON p.id=w.professional_id
      WHERE p.business_id=? ORDER BY w.professional_id,w.weekday,w.opens
      """)
            .param(b.id())
            .query(Period.class)
            .list();
    var leaves =
        db.sql(
                """
      SELECT l.professional_id,(l.starts_at AT TIME ZONE ?)::date AS "from",((l.ends_at-interval '1 microsecond') AT TIME ZONE ?)::date AS "to"
      FROM time_off l JOIN professional p ON p.id=l.professional_id WHERE p.business_id=? AND l.ends_at>now() ORDER BY l.starts_at
      """)
            .params(b.zoneId(), b.zoneId(), b.id())
            .query(Leave.class)
            .list();
    return new Settings(pros, services, periods, leaves);
  }

  private void lock(Business b, long pro) {
    if (db.sql("SELECT id FROM professional WHERE business_id=? AND id=? FOR UPDATE")
        .params(b.id(), pro)
        .query(Long.class)
        .optional()
        .isEmpty()) throw invalid();
  }

  private void offer(Business b, long pro, long service) {
    if (db.sql(
                """
      INSERT INTO offering SELECT ?,?,id FROM service WHERE id=? AND business_id=?
      """)
            .params(b.id(), pro, service, b.id())
            .update()
        != 1) throw invalid();
  }

  @Transactional
  public long addService(Business b, NewService body) {
    var id =
        db.sql(
                "INSERT INTO service(business_id,name,duration_minutes,price) VALUES(?,?,?,?) RETURNING id")
            .params(b.id(), body.name().strip(), body.minutes(), body.price())
            .query(Long.class)
            .single();
    for (long pro : new TreeSet<>(body.professionals())) {
      lock(b, pro);
      offer(b, pro, id);
    }
    return id;
  }

  @Transactional
  public long addProfessional(Business b, NewProfessional body) {
    if (body.password().getBytes(StandardCharsets.UTF_8).length > 72) throw invalid();
    var id =
        db.sql("INSERT INTO professional(business_id,name) VALUES(?,?) RETURNING id")
            .params(b.id(), body.name().strip())
            .query(Long.class)
            .single();
    for (long service : body.services()) offer(b, id, service);
    try {
      db.sql(
              "INSERT INTO app_account(email,password_hash,role,business_id,professional_id) VALUES(?,?,'professional',?,?)")
          .params(
              body.email().strip().toLowerCase(Locale.ROOT),
              passwords.encode(body.password()),
              b.id(),
              id)
          .update();
    } catch (DuplicateKeyException e) {
      throw conflict();
    }
    return id;
  }

  @Transactional
  public void setHours(Business b, Hours body) {
    long id = body.professionalId();
    lock(b, id);
    var sorted = body.shifts().stream().sorted(Comparator.comparing(Shift::opens)).toList();
    LocalTime prior = LocalTime.MIN;
    for (var shift : sorted) {
      if (!shift.opens().isBefore(shift.closes()) || shift.opens().isBefore(prior)) throw invalid();
      prior = shift.closes();
    }
    for (int day : body.weekdays()) {
      db.sql("DELETE FROM working_period WHERE professional_id=? AND weekday=?")
          .params(id, day)
          .update();
      for (var shift : sorted)
        db.sql("INSERT INTO working_period VALUES (?,?,?,?)")
            .params(id, day, shift.opens(), shift.closes())
            .update();
      boolean orphan =
          db.sql(
                  """
        SELECT EXISTS(SELECT 1 FROM appointment a WHERE a.professional_id=:pro AND a.ends_at>now()
          AND a.status IN ('scheduled','confirmed') AND extract(isodow FROM a.starts_at AT TIME ZONE :zone)=:day
          AND NOT EXISTS(SELECT 1 FROM working_period w WHERE w.professional_id=:pro AND w.weekday=:day
            AND w.opens<=(a.starts_at AT TIME ZONE :zone)::time AND w.closes>=(a.ends_at AT TIME ZONE :zone)::time))
        """)
              .param("day", day)
              .param("zone", b.zoneId())
              .param("pro", id)
              .query(Boolean.class)
              .single();
      if (orphan) throw conflict();
    }
  }

  @Transactional
  public long addLeave(Business b, Leave body) {
    DashboardService.validate(body.from(), body.to());
    var zone = ZoneId.of(b.zoneId());
    var start = body.from().atStartOfDay(zone).toOffsetDateTime();
    var end = body.to().plusDays(1).atStartOfDay(zone).toOffsetDateTime();
    lock(b, body.professionalId());
    boolean blocked =
        db.sql(
                """
      SELECT EXISTS(SELECT 1 FROM appointment WHERE professional_id=? AND starts_at<? AND ends_at>?
        AND status IN ('scheduled','confirmed') UNION ALL
        SELECT 1 FROM time_off WHERE professional_id=? AND starts_at<? AND ends_at>?)
      """)
            .params(body.professionalId(), end, start, body.professionalId(), end, start)
            .query(Boolean.class)
            .single();
    if (blocked) throw conflict();
    return db.sql(
            "INSERT INTO time_off(professional_id,starts_at,ends_at) VALUES(?,?,?) RETURNING id")
        .params(body.professionalId(), start, end)
        .query(Long.class)
        .single();
  }
}
