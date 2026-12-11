package br.dev.agendai.scheduling;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

final class SlotCalculator {
  private static final Duration STEP = Duration.ofMinutes(15);

  private SlotCalculator() {}

  static List<TimeRange> available(
      List<TimeRange> shifts, List<TimeRange> busy, Duration duration, Instant now) {
    var slots = new ArrayList<TimeRange>();
    for (var shift : shifts) {
      for (var start = shift.start();
          !start.plus(duration).isAfter(shift.end());
          start = start.plus(STEP)) {
        var slot = new TimeRange(start, start.plus(duration));
        if (!start.isBefore(now) && busy.stream().noneMatch(slot::overlaps)) {
          slots.add(slot);
        }
      }
    }
    return List.copyOf(slots);
  }
}
