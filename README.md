# Agendaí

API de agendamento para pequenos negócios. O cliente escolhe um serviço e um profissional e consulta os horários em que o atendimento cabe por inteiro. Este primeiro marco entrega o catálogo e a consulta de disponibilidade. [English](README.en.md)

## Experimente

Na raiz do projeto, com Docker e Compose:

```sh
docker compose up --build
```

Abra o [Swagger UI](http://localhost:8080/swagger-ui/index.html). Em **GET /api/businesses/{slug}/catalog**, use `barbearia-demo` como slug. Escolha um par de IDs de serviço e profissional na resposta. Em **GET /api/businesses/{slug}/availability**, informe esses IDs e uma data futura no formato `AAAA-MM-DD`. O campo `zoneId` indica o fuso do negócio. Os campos `start` e `end` são instantes UTC.

Na barbearia fictícia, Alex atende de segunda a sábado, das 9h às 12h e das 13h às 18h em São Paulo. Um corte leva 30 minutos. Corte e barba leva uma hora. Às 11h30 ainda cabe um corte antes do almoço. Um atendimento de uma hora precisa começar até as 11h ou esperar pelo turno da tarde.

A API responde com lista vazia em dia fechado, HTTP 404 para um serviço que o profissional não oferece e HTTP 400 para data inválida. Os endpoints públicos deste marco são de leitura. Autenticação e criação de reservas pela API são o próximo marco.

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

## Autor

João Pedro Neves de Siqueira. [Perfil no GitHub](https://github.com/JoaoNevesdeSiqueira)
