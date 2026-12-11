package br.dev.agendai.scheduling;

import io.swagger.v3.oas.annotations.Operation;
import java.time.LocalDate;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/businesses/{slug}")
public class ScheduleController {
  private final AvailabilityService scheduling;

  ScheduleController(AvailabilityService scheduling) {
    this.scheduling = scheduling;
  }

  @GetMapping("/catalog")
  @Operation(summary = "List services and professionals for a business")
  public AvailabilityService.Catalog catalog(@PathVariable String slug) {
    return scheduling.catalog(slug);
  }

  @GetMapping("/availability")
  @Operation(summary = "List available appointment intervals for a local calendar date")
  public AvailabilityService.Availability availability(
      @PathVariable String slug,
      @RequestParam long professionalId,
      @RequestParam long serviceId,
      @RequestParam LocalDate date) {
    return scheduling.availability(slug, professionalId, serviceId, date);
  }
}
