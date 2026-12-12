package br.dev.agendai.scheduling;

import java.math.BigDecimal;
import java.time.*;
import java.util.List;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AvailabilityService {
  private final JdbcClient db;
  private final Clock clock;

  private final boolean showcase;

  AvailabilityService(JdbcClient db, Clock clock, Environment env) {
    this.db = db;
    this.clock = clock;
    this.showcase = env.matchesProfiles("showcase");
  }

  public record Offering(
      long serviceId,
      String serviceName,
      int minutes,
      BigDecimal price,
      long professionalId,
      String professionalName) {}

  public record Catalog(String name, String zoneId, List<Offering> offerings, boolean showcase) {}

  public record Availability(LocalDate date, String zoneId, List<TimeRange> slots) {}

  private record Business(long id, String name, String zoneId) {}

  private Business business(String slug) {
    return db.sql("SELECT id, name, zone_id FROM business WHERE slug = ?")
        .param(slug)
        .query(Business.class)
        .optional()
        .orElseThrow(() -> missing("Business not found"));
  }

  private static ResponseStatusException missing(String message) {
    return new ResponseStatusException(HttpStatus.NOT_FOUND, message);
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Catalog catalog(String slug) {
    var b = business(slug);
    var offerings =
        db.sql(
                """
            SELECT s.id AS service_id, s.name AS service_name, s.duration_minutes AS minutes,
                   s.price, p.id AS professional_id, p.name AS professional_name
            FROM offering o JOIN service s ON o.service_id=s.id
            JOIN professional p ON o.professional_id=p.id
            WHERE o.business_id=? ORDER BY s.name,p.name,s.id,p.id
            """)
            .param(b.id())
            .query(Offering.class)
            .list();
    return new Catalog(b.name(), b.zoneId(), offerings, showcase);
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Availability availability(
      String slug, long professionalId, long serviceId, LocalDate date) {
    var b = business(slug);
    var zone = ZoneId.of(b.zoneId());
    int minutes =
        db.sql(
                """
            SELECT s.duration_minutes FROM offering o JOIN service s ON s.id=o.service_id
            WHERE o.business_id=? AND o.professional_id=? AND o.service_id=?
            """)
            .params(b.id(), professionalId, serviceId)
            .query(Integer.class)
            .optional()
            .orElseThrow(() -> missing("Service and professional combination not found"));
    var shifts =
        db.sql(
                """
            SELECT opens, closes FROM working_period
            WHERE professional_id=? AND weekday=? ORDER BY opens
            """)
            .params(professionalId, date.getDayOfWeek().getValue())
            .query(
                (rs, row) ->
                    new TimeRange(
                        date.atTime(rs.getObject(1, LocalTime.class)).atZone(zone).toInstant(),
                        date.atTime(rs.getObject(2, LocalTime.class)).atZone(zone).toInstant()))
            .list();

    var from = date.atStartOfDay(zone).toOffsetDateTime();
    var until = date.plusDays(1).atStartOfDay(zone).toOffsetDateTime();
    var busy =
        db.sql(
                """
            SELECT starts_at, ends_at FROM time_off
            WHERE professional_id=:id AND starts_at<:until AND ends_at>:from
            UNION ALL
            SELECT starts_at, ends_at FROM appointment
            WHERE professional_id=:id AND status<>'cancelled'
              AND starts_at<:until AND ends_at>:from
            """)
            .param("id", professionalId)
            .param("from", from)
            .param("until", until)
            .query(
                (rs, row) ->
                    new TimeRange(
                        rs.getObject(1, OffsetDateTime.class).toInstant(),
                        rs.getObject(2, OffsetDateTime.class).toInstant()))
            .list();
    return new Availability(
        date,
        b.zoneId(),
        SlotCalculator.available(shifts, busy, Duration.ofMinutes(minutes), clock.instant()));
  }
}
