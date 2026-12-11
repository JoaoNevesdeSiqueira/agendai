package br.dev.agendai.scheduling;

import java.time.Instant;

public record TimeRange(Instant start, Instant end) {
  boolean overlaps(TimeRange other) {
    return start.isBefore(other.end) && other.start.isBefore(end);
  }
}
