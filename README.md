# Agendaí

API de agendamento para pequenos negócios. O cliente consulta horários, entra na conta e faz sua reserva. O profissional acompanha a própria agenda e o dono administra as reservas do negócio. [English](README.en.md)

## Experimente

Na raiz do projeto, com Docker e Compose:

```sh
docker compose up --build
```

Abra o [Swagger UI](http://localhost:8080/swagger-ui/index.html). Em **GET /api/businesses/{slug}/catalog**, use `barbearia-demo` como slug. Escolha um par de IDs de serviço e profissional na resposta. Em **GET /api/businesses/{slug}/availability**, informe esses IDs e uma data futura no formato `AAAA-MM-DD`. O campo `zoneId` indica o fuso do negócio. Os campos `start` e `end` são instantes UTC.

Na barbearia fictícia, Alex atende de segunda a sábado, das 9h às 12h e das 13h às 18h em São Paulo. Um corte leva 30 minutos. Corte e barba leva uma hora. Às 11h30 ainda cabe um corte antes do almoço. Um atendimento de uma hora precisa começar até as 11h ou esperar pelo turno da tarde.

A consulta pública de disponibilidade retorna lista vazia em dia fechado, HTTP 404 para um serviço que o profissional não oferece e HTTP 400 para data inválida.

## Faça a primeira reserva pelo Swagger

1. Use **POST /api/auth/login** com `{"email":"cliente@agendai.example","password":"DemoAgenda2026!"}`. Copie o `accessToken`, clique em **Authorize** e cole o token no campo **bearer**.
2. Consulte a disponibilidade. Copie o `start` de um horário futuro e use-o como `startsAt` em **POST /api/businesses/{slug}/appointments**, junto com os mesmos `professionalId` e `serviceId`. Para a demonstração, o slug é `barbearia-demo`.
3. A resposta **201** traz o identificador, o preço contratado e o fim do atendimento. Se outro cliente já tiver ocupado o intervalo, a API retorna **409**. Consulte novamente os horários para escolher outro.
4. Consulte suas reservas com **GET /api/businesses/{slug}/appointments**. A lista aceita `limit` de 1 a 100 e `offset` a partir de zero. Para cancelar, use **POST /api/businesses/{slug}/appointments/{id}/cancel**. O horário volta à disponibilidade.

As três contas abaixo são fictícias, compartilham a senha `DemoAgenda2026!` e são criadas pelo perfil de demonstração.

| Conta | Acesso |
| --- | --- |
| `cliente@agendai.example` | Cria reservas em nome próprio e consulta ou cancela as suas. |
| `alex@agendai.example` | Consulta, cancela e atualiza atendimentos atribuídos a Alex. |
| `dono@agendai.example` | Consulta, cancela e atualiza os atendimentos de toda a barbearia. |

Para testar outro papel, use o login da conta correspondente e troque o token em **Authorize**. Um usuário sem sessão recebe **401**. Uma operação indisponível para seu papel recebe **403**. Consultar uma reserva fora da agenda autorizada recebe **404**.

### Estados e prazo de cancelamento

Uma reserva começa como `scheduled`. O profissional responsável ou o dono pode usar **PATCH /api/businesses/{slug}/appointments/{id}/status** com o campo `status`. Antes do início, pode confirmar a reserva com `confirmed`. Ao fim, um atendimento confirmado pode passar a `completed`. A partir do início, um atendimento agendado ou confirmado pode passar a `no_show`.

O cancelamento de uma reserva agendada ou confirmada exige antecedência de duas horas por padrão, inclusive para a equipe. Cada negócio define esse prazo na coluna `business.cancellation_notice_minutes`. Repetir um cancelamento já aplicado devolve a reserva cancelada. A API calcula preço e duração a partir do serviço no momento da reserva. A identidade do cliente vem da sessão.

### Renovação da sessão

O login devolve um JWT de acesso com validade de 15 minutos e um token de renovação válido por sete dias. Envie `{"refreshToken":"<token recebido>"}` em **POST /api/auth/refresh** e guarde o novo par. Cada renovação consome o token anterior na mesma transação. As senhas são armazenadas com BCrypt e o banco guarda apenas o hash SHA-256 dos tokens de renovação.

Em ambientes fora da demonstração, configure `JWT_SECRET_BASE64` com pelo menos 32 bytes aleatórios codificados em Base64. Na demo, uma chave temporária é gerada na inicialização quando a variável fica vazia. Nesse caso, reiniciar a aplicação invalida os JWTs de acesso emitidos anteriormente.

## Como funciona

```mermaid
flowchart LR
  Client[Cliente] -->|HTTP GET| API[Spring MVC]
  API --> Service[AvailabilityService]
  Service -->|catálogo, turnos e bloqueios| DB[(PostgreSQL)]
  Service --> Calculator[SlotCalculator]
  Calculator -->|intervalos livres| API
```

Um negócio tem profissionais e serviços. A tabela `offering` indica quais serviços cada profissional oferece naquele negócio. A disponibilidade é calculada em uma transação de leitura com snapshot consistente. O início avança de 15 em 15 minutos a partir da abertura de cada turno. O atendimento inteiro precisa caber no turno. Folgas e reservas que ocupam horário retiram todos os intervalos sobrepostos. Reservas canceladas liberam o período.

O banco usa `tstzrange` com início incluso e fim exclusivo. Um atendimento pode começar no instante em que outro termina. Uma restrição de exclusão com `btree_gist` impede que o mesmo profissional tenha duas reservas ativas sobrepostas. Preço contratado e intervalo ficam na reserva para preservar sua condição original se o serviço mudar.

## Execução local com Java e PostgreSQL

Use JDK 25 e PostgreSQL 18.7 com `btree_gist` disponível. Crie um banco vazio e use uma conta com permissão para aplicar as migrations e habilitar essa extensão. Em PowerShell, na pasta `api/`, configure `DB_URL`, `DB_USER` e `DB_PASSWORD` de acordo com sua instalação. O exemplo abaixo usa as credenciais fictícias da demonstração:

```powershell
$env:DB_URL = 'jdbc:postgresql://localhost:5432/agendai'
$env:DB_USER = 'agendai'
$env:DB_PASSWORD = 'agendai_demo'
$env:SPRING_PROFILES_ACTIVE = 'demo'
.\mvnw.cmd spring-boot:run
```

Flyway cria o esquema. O perfil `demo` também carrega a barbearia fictícia em um banco dedicado a demonstração. A aplicação fornece [OpenAPI](http://localhost:8080/v3/api-docs) e [health check](http://localhost:8080/actuator/health). O Compose publica a API apenas no loopback.

## Testes e cobertura

Execute `./mvnw verify` em `api/` (no Windows, `.\mvnw.cmd verify`). O build compila, verifica a formatação com Spotless, executa JUnit e gera o relatório JaCoCo em `target/site/jacoco/index.html`. O mínimo é 70% de linhas para cada uma das classes de regra e serviço.

Por padrão os testes de integração iniciam PostgreSQL 18.7 com Testcontainers e exigem Docker ativo. Para executar sem Docker, configure `TEST_DB_URL`, `TEST_DB_USER` e `TEST_DB_PASSWORD` para um banco PostgreSQL **exclusivo de teste**. A suíte aplica as migrations em um esquema de nome aleatório a cada execução.

Os três testes de regra cobrem duração, passagem pelo almoço, intervalos adjacentes e remoção de horários passados. Quatro testes de integração exercitam HTTP, catálogo, Swagger, limites de expediente, folga, cancelamento e concorrência. No teste de disputa, duas conexões tentam gravar o mesmo intervalo. O teste observa a espera pela primeira transação, confirma essa transação e verifica o código PostgreSQL `23P01` para a segunda. Por fim, conta exatamente uma reserva gravada.

Os testes HTTP do segundo marco verificam também login, expiração e renovação, isolamento de clientes, profissionais e negócios, prazo de cancelamento e transições de estado. Na disputa entre dois clientes pelo mesmo horário, a suíte exige uma resposta 201, uma resposta 409 e uma única reserva ativa no PostgreSQL.

## Autor

João Pedro Neves de Siqueira. [Perfil no GitHub](https://github.com/JoaoNevesdeSiqueira)
