# Agendaí

A API atende o agendamento público e os painéis do profissional e do dono. Antes de começar outro marco, leia o plano privado mantido na raiz do portfólio. Registre mudanças pequenas com código em inglês e documentação em português.

- Na raiz, valide com `docker compose config --quiet`. Em um host com Docker Engine, use `docker compose up --build --wait`. Consulte o estado dos testes em `docs/VALIDACAO.md`.
- Em `web/`, use `pnpm install --frozen-lockfile`, `pnpm dev` e `pnpm check`. Com a aplicação de demonstração no ar, rode `pnpm e2e`. A interface local fica em http://127.0.0.1:5173.
- Em `api/`, `./mvnw verify` compila, testa, verifica a formatação, gera cobertura e empacota o JAR. No Windows, use `.\mvnw.cmd verify`.
- Para formatar, execute `./mvnw spotless:apply`. Para executar localmente, configure a conexão PostgreSQL conforme o README e use `./mvnw spring-boot:run`.
- Use banco de teste separado. Com Docker disponível, o teste de integração cria seu próprio PostgreSQL com Testcontainers.
- Para testar os cadastros pelo navegador, use `E2E_DISPOSABLE_DB=true` apenas com a API apontando para um banco descartável. Esse cenário grava novos cadastros.
- Para a vitrine, use o perfil `showcase` e uma chave JWT própria. Em `web/`, configure `PUBLIC_API_ORIGIN` e rode `pnpm run build:netlify`. Com a vitrine de teste disponível, defina `E2E_SHOWCASE=true` e execute `pnpm exec playwright test tests/showcase.spec.ts`. Consulte `docs/PUBLICACAO.md`.
- Para a demonstração do GitHub Pages, defina `VITE_API_ORIGIN` com a origem HTTPS do Render e rode `pnpm run build:pages` em `web/`. O teste de navegador usa `E2E_PAGES=true` e `WEB_ORIGIN` com a URL completa, incluindo a barra final. Rode `pnpm exec playwright test tests/pages.spec.ts` para o simulador. Com `E2E_API_ORIGIN` definido, o teste cria e cancela uma reserva na base compartilhada. Consulte `docs/VALIDACAO.md`.
