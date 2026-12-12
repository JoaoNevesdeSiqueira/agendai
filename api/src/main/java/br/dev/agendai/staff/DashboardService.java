package br.dev.agendai.staff;

import br.dev.agendai.staff.StaffController.Business;
import java.math.*;
import java.time.*;
import java.time.temporal.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class DashboardService {
  private final JdbcClient db;

  DashboardService(JdbcClient db) {
    this.db = db;
  }

  public record Visit(
      long id,
      String professional,
      String service,
      String customer,
      OffsetDateTime startsAt,
      OffsetDateTime endsAt,
      BigDecimal bookedPrice,
      String status) {}

  public record Agenda(
      LocalDate from, LocalDate to, int cancellationNoticeMinutes, List<Visit> visits) {}

  public record Day(LocalDate date, BigDecimal revenue) {}

  public record Sales(long serviceId, String name, long count, BigDecimal revenue) {}

  public record Report(
      BigDecimal revenue,
      long completed,
      long absent,
      BigDecimal absenceRate,
      List<Day> days,
      List<Sales> services) {}

  private record Row(
      LocalDate day,
      long serviceId,
      String name,
      long completed,
      long absent,
      BigDecimal revenue) {}

  static void validate(LocalDate from, LocalDate to) {
    if (from.getYear() < 1
        || to.getYear() > 9999
        || to.isBefore(from)
        || ChronoUnit.DAYS.between(from, to) >= 366)
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid date interval");
  }

  private JdbcClient.StatementSpec period(String sql, Business b, LocalDate from, LocalDate to) {
    var zone = ZoneId.of(b.zoneId());
    return db.sql(sql)
        .param("business", b.id())
        .param("start", from.atStartOfDay(zone).toOffsetDateTime())
        .param("end", to.plusDays(1).atStartOfDay(zone).toOffsetDateTime());
  }

  public Agenda agenda(Business b, LocalDate date, boolean week) {
    var from = week ? date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)) : date;
    var to = week ? from.plusDays(6) : from;
    validate(from, to);
    var sql =
        """
      SELECT a.id,p.name professional,s.name service, c.email customer,a.starts_at,a.ends_at,a.booked_price,a.status
      FROM appointment a JOIN professional p ON a.professional_id=p.id
      JOIN service s ON a.service_id=s.id LEFT JOIN app_account c ON c.id=a.customer_ref
      WHERE a.business_id=:business AND a.starts_at>=:start AND a.starts_at<:end
      """
            + (b.professionalId() == null ? "" : " AND a.professional_id=:pro ")
            + " ORDER BY a.starts_at,a.id";
    var query = period(sql, b, from, to);
    if (b.professionalId() != null) query = query.param("pro", b.professionalId());
    return new Agenda(from, to, b.cancellationNoticeMinutes(), query.query(Visit.class).list());
  }

  public Report report(Business b, LocalDate from, LocalDate to) {
    validate(from, to);
    var rows =
        period(
                """
      SELECT (a.starts_at AT TIME ZONE :zone)::date AS day, s.id AS service_id,s.name,
        count(*) FILTER (WHERE a.status='completed') AS completed,
        count(*) FILTER (WHERE a.status='no_show') AS absent,
        coalesce(sum(a.booked_price) FILTER (WHERE a.status='completed'),0) AS revenue
      FROM appointment a JOIN service s ON s.id=a.service_id
      WHERE a.business_id=:business AND a.starts_at>=:start AND a.starts_at<:end
        AND a.status IN ('completed','no_show')
      GROUP BY 1,2,3
      """,
                b,
                from,
                to)
            .param("zone", b.zoneId())
            .query(Row.class)
            .list();
    Map<LocalDate, BigDecimal> days = new LinkedHashMap<>();
    from.datesUntil(to.plusDays(1)).forEach(d -> days.put(d, BigDecimal.ZERO));
    Map<Long, Sales> sales = new HashMap<>();
    long completed = 0, absent = 0;
    BigDecimal revenue = BigDecimal.ZERO;
    for (var row : rows) {
      absent += row.absent();
      if (row.completed() == 0) continue;
      completed += row.completed();
      revenue = revenue.add(row.revenue());
      days.merge(row.day(), row.revenue(), BigDecimal::add);
      var previous =
          sales.getOrDefault(
              row.serviceId(), new Sales(row.serviceId(), row.name(), 0, BigDecimal.ZERO));
      sales.put(
          row.serviceId(),
          new Sales(
              row.serviceId(),
              row.name(),
              previous.count() + row.completed(),
              previous.revenue().add(row.revenue())));
    }
    var rate =
        completed + absent == 0
            ? BigDecimal.ZERO
            : BigDecimal.valueOf(absent * 100)
                .divide(BigDecimal.valueOf(completed + absent), 2, RoundingMode.HALF_UP);
    return new Report(
        revenue,
        completed,
        absent,
        rate,
        days.entrySet().stream().map(e -> new Day(e.getKey(), e.getValue())).toList(),
        sales.values().stream()
            .sorted(
                Comparator.comparingLong(Sales::count)
                    .reversed()
                    .thenComparing(Sales::name)
                    .thenComparingLong(Sales::serviceId))
            .toList());
  }
}
