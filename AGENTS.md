# Agendaí

A API atende o agendamento público e os painéis do profissional e do dono. Antes de começar outro marco, leia o plano privado mantido na raiz do portfólio. Registre mudanças pequenas com código em inglês e documentação em português.

- Na raiz, `docker compose up --build` inicia o site, a API e o PostgreSQL com dados fictícios.
- Em `web/`, use `pnpm install --frozen-lockfile`, `pnpm dev` e `pnpm check`. Com a aplicação de demonstração no ar, rode `pnpm e2e`. A interface local fica em http://127.0.0.1:5173.
- Em `api/`, `./mvnw verify` compila, testa, verifica a formatação, gera cobertura e empacota o JAR. No Windows, use `.\mvnw.cmd verify`.
- Para formatar, execute `./mvnw spotless:apply`. Para executar localmente, configure a conexão PostgreSQL conforme o README e use `./mvnw spring-boot:run`.
- Use banco de teste separado. Com Docker disponível, o teste de integração cria seu próprio PostgreSQL com Testcontainers.
- Para testar os cadastros pelo navegador, use `E2E_DISPOSABLE_DB=true` apenas com a API apontando para um banco descartável. Esse cenário grava novos cadastros.
