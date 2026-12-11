package br.dev.agendai.booking;

import br.dev.agendai.auth.Account;
import br.dev.agendai.scheduling.AvailabilityService;
import java.math.BigDecimal;
import java.sql.SQLException;
import java.time.*;
import java.util.*;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class BookingService {
  private final JdbcClient db;
  private final AvailabilityService schedules;
  private final Clock clock;

  BookingService(JdbcClient db, AvailabilityService schedules, Clock clock) {
    this.db = db;
    this.schedules = schedules;
    this.clock = clock;
  }

  public record Booking(
      long id,
      long professionalId,
      long serviceId,
      UUID customerRef,
      OffsetDateTime startsAt,
      OffsetDateTime endsAt,
      BigDecimal bookedPrice,
      String status) {}

  private record Business(long id, String zoneId, int cancellationNoticeMinutes) {}

  private static final String COLUMNS =
      "id,professional_id,service_id,customer_ref,starts_at,ends_at,booked_price,status";

  private static ResponseStatusException conflict(String message) {
    return new ResponseStatusException(HttpStatus.CONFLICT, message);
  }

  private static ResponseStatusException missing() {
    return new ResponseStatusException(HttpStatus.NOT_FOUND, "Resource not found");
  }

  private static ResponseStatusException forbidden() {
    return new ResponseStatusException(HttpStatus.FORBIDDEN, "Action unavailable to this role");
  }

  private Business business(String slug, Account actor) {
    var b =
        db.sql("SELECT id,zone_id,cancellation_notice_minutes FROM business WHERE slug=?")
            .param(slug)
            .query(Business.class)
            .optional()
            .orElseThrow(BookingService::missing);
    if (actor.businessId() != null && actor.businessId() != b.id()) throw missing();
    return b;
  }

  private JdbcClient.StatementSpec visible(String sqlSuffix, Account actor) {
    String select = "SELECT " + COLUMNS + " FROM appointment WHERE business_id = :business";
    return switch (actor.role()) {
      case "customer" ->
          db.sql(select + " AND customer_ref=:user " + sqlSuffix).param("user", actor.id());
      case "professional" ->
          db.sql(select + " AND professional_id=:user " + sqlSuffix)
              .param("user", actor.professionalId());
      case "owner" -> db.sql(select + " " + sqlSuffix);
      default -> throw forbidden();
    };
  }

  @Transactional(readOnly = true)
  public List<Booking> list(String slug, Account actor, int limit, int offset) {
    var b = business(slug, actor);
    return visible("ORDER BY starts_at,id LIMIT :limit OFFSET :offset", actor)
        .param("business", b.id())
        .param("limit", limit)
        .param("offset", offset)
        .query(Booking.class)
        .list();
  }

  @Transactional(readOnly = true)
  public Booking get(String slug, Account actor, long id) {
    return find(business(slug, actor), actor, id, false);
  }

  private Booking find(Business b, Account actor, long id, boolean lock) {
    return visible("AND id=:id" + (lock ? " FOR UPDATE" : ""), actor)
        .param("business", b.id())
        .param("id", id)
        .query(Booking.class)
        .optional()
        .orElseThrow(BookingService::missing);
  }

  @Transactional
  public Booking create(
      String slug, Account actor, long professionalId, long serviceId, OffsetDateTime start) {
    if (!actor.role().equals("customer")) throw forbidden();
    var b = business(slug, actor);
    // Serialize availability rechecks per professional. The exclusion constraint also protects
    // independent writers.
    var price =
        db.sql(
                """
            SELECT s.price FROM offering o JOIN professional p ON o.professional_id=p.id
            JOIN service s ON o.service_id=s.id WHERE o.business_id=? AND p.id=? AND s.id=?
            FOR UPDATE OF p FOR SHARE OF s
            """)
            .params(b.id(), professionalId, serviceId)
            .query(BigDecimal.class)
            .optional()
            .orElseThrow(BookingService::missing);
    var date = start.atZoneSameInstant(ZoneId.of(b.zoneId())).toLocalDate();
    var slot =
        schedules.availability(slug, professionalId, serviceId, date).slots().stream()
            .filter(candidate -> candidate.start().equals(start.toInstant()))
            .findFirst()
            .orElseThrow(() -> conflict("Time slot is unavailable"));
    try {
      return db.sql(
              "INSERT INTO appointment(business_id,professional_id,service_id,customer_ref,starts_at,ends_at,booked_price,status) VALUES(?,?,?,?,?,?,?,'scheduled') RETURNING "
                  + COLUMNS)
          .params(
              b.id(),
              professionalId,
              serviceId,
              actor.id(),
              start,
              slot.end().atOffset(ZoneOffset.UTC),
              price)
          .query(Booking.class)
          .single();
    } catch (DataAccessException error) {
      if (error.getMostSpecificCause() instanceof SQLException sql
          && "23P01".equals(sql.getSQLState())) throw conflict("Time slot is unavailable");
      throw error;
    }
  }

  @Transactional
  public Booking change(String slug, Account actor, long id, String target) {
    var b = business(slug, actor);
    if (!target.equals("cancelled") && actor.role().equals("customer")) throw forbidden();
    var current = find(b, actor, id, true);
    if (current.status().equals(target)) return current;
    boolean open = current.status().equals("scheduled") || current.status().equals("confirmed");
    var now = clock.instant();
    boolean valid =
        switch (target) {
          case "cancelled" ->
              open
                  && !now.isAfter(
                      current
                          .startsAt()
                          .toInstant()
                          .minusSeconds(60L * b.cancellationNoticeMinutes()));
          case "confirmed" ->
              current.status().equals("scheduled") && now.isBefore(current.startsAt().toInstant());
          case "completed" ->
              current.status().equals("confirmed") && !now.isBefore(current.endsAt().toInstant());
          case "no_show" -> open && !now.isBefore(current.startsAt().toInstant());
          default -> false;
        };
    if (!valid) throw conflict("Transition unavailable for this time or current status");
    return db.sql("UPDATE appointment SET status=? WHERE id=? RETURNING " + COLUMNS)
        .params(target, id)
        .query(Booking.class)
        .single();
  }
}
