package br.dev.agendai.scheduling;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.*;
import java.util.List;
import org.junit.jupiter.api.Test;

class SlotCalculatorTest {
  private final Instant opening = Instant.parse("2026-12-14T12:00:00Z");

  private TimeRange range(int start, int end) {
    return new TimeRange(opening.plusSeconds(start * 60L), opening.plusSeconds(end * 60L));
  }

  @Test
  void slotsCanEndAtClosingOrStartAtTheEndOfAnAppointment() {
    var found =
        SlotCalculator.available(
            List.of(range(0, 120)), List.of(range(30, 90)), Duration.ofMinutes(30), opening);
    assertThat(found).containsExactly(range(0, 30), range(90, 120));
  }

  @Test
  void durationCannotCrossLunchAndPastSlotsAreHidden() {
    var found =
        SlotCalculator.available(
            List.of(range(0, 60), range(120, 180)),
            List.of(),
            Duration.ofHours(1),
            opening.plusSeconds(1));
    assertThat(found).containsExactly(range(120, 180));
  }

  @Test
  void anAppointmentThatStartsBeforeOpeningStillBlocksOverlaps() {
    var found =
        SlotCalculator.available(
            List.of(range(0, 60)), List.of(range(-30, 10)), Duration.ofMinutes(30), opening);
    assertThat(found).containsExactly(range(15, 45), range(30, 60));
  }
}
