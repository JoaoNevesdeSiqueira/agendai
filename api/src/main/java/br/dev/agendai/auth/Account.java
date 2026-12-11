package br.dev.agendai.auth;

import java.util.UUID;

public record Account(UUID id, String role, Long businessId, Long professionalId) {}
