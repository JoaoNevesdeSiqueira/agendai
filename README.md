# Agendaí

**[Experimentar o agendamento](https://joaonevesdesiqueira.github.io/agendai/)** · [Abrir painel da equipe](https://joaonevesdesiqueira.github.io/agendai/#/painel/barbearia-demo)

[![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-275940)](LICENSE)
[![Java 25](https://img.shields.io/badge/Java-25-315263)](api/pom.xml)
[![React 19](https://img.shields.io/badge/React-19-185c70)](web/package.json)
[![PostgreSQL 18](https://img.shields.io/badge/PostgreSQL-18-336791)](compose.yaml)

Agendamento para pequenos negócios. Pelo celular, o cliente escolhe serviço, profissional e horário. A equipe acompanha a agenda e registra atendimentos. O dono gerencia o expediente e acompanha o faturamento. [English](README.en.md)

[![API](https://github.com/JoaoNevesdeSiqueira/agendai/actions/workflows/api.yml/badge.svg?branch=main)](https://github.com/JoaoNevesdeSiqueira/agendai/actions/workflows/api.yml)
[![Web](https://github.com/JoaoNevesdeSiqueira/agendai/actions/workflows/web.yml/badge.svg?branch=main)](https://github.com/JoaoNevesdeSiqueira/agendai/actions/workflows/web.yml)

[Resultados dos testes](docs/VALIDACAO.md) · [Publicação da vitrine](docs/PUBLICACAO.md) · [Histórico](CHANGELOG.md)

## Experimente no navegador

Na [demonstração interativa](https://joaonevesdesiqueira.github.io/agendai/), escolha um serviço, Alex e um horário futuro. Use a conta de demonstração e confirme. No comprovante, toque em **Ver na agenda da equipe** e entre como **Profissional** para encontrar a reserva. Para consultar o faturamento, use **Sair**, escolha **Dono** e abra **Relatórios**.

A interface React no GitHub Pages consulta a [API Java no Render](https://agendai-api-jpneves.onrender.com/actuator/health) e grava as reservas no PostgreSQL do Neon. **As contas e reservas são compartilhadas. Use apenas dados fictícios.** A edição dos cadastros está bloqueada na demonstração pública.

O servidor gratuito pode levar mais de um minuto para iniciar. Para experimentar imediatamente, abra a [simulação local](https://joaonevesdesiqueira.github.io/agendai/?local=1). Nesse modo, as reservas ficam no navegador e não são enviadas ao servidor.

## Executar a aplicação completa

Com Docker e Compose, execute na raiz do projeto.

```sh
docker compose up --build --wait
```

Abra a [barbearia de demonstração](http://127.0.0.1:5173/agendar/barbearia-demo). Selecione **Corte** ou **Corte e barba**, escolha **Alex** e avance até um dia com vagas. Toque em um horário, confira o resumo e escolha **Usar conta de demonstração**. Toque em **Confirmar reserva** para gravar o agendamento. O comprovante mostra o número da reserva, o preço, a data e os horários de início e fim no fuso da barbearia.

Se outra pessoa ocupar o horário, a tela volta à lista atualizada e preserva o serviço e o profissional. Se a conexão falhar durante o envio, o botão **Verificar reserva** procura o agendamento na conta antes de oferecer uma nova tentativa.

## Agendamento pelo celular

<p>
  <img src="docs/img/servicos.png" width="23%" align="top" alt="Escolha entre corte e corte com barba, com duração e preço">
  <img src="docs/img/horarios.png" width="23%" align="top" alt="Horários disponíveis de Alex com 9h30 selecionado">
  <img src="docs/img/revisao.png" width="23%" align="top" alt="Revisão do serviço de corte e barba por R$ 70,00">
  <img src="docs/img/confirmacao.png" width="23%" align="top" alt="Comprovante do atendimento das 9h30 às 10h30">
</p>

As telas mostram uma reserva de demonstração, cancelada após o teste.

## Painel da equipe

Abra o [painel local](http://127.0.0.1:5173/painel/barbearia-demo) ou toque em **Painel** no topo da página de agendamento. Escolha uma conta de demonstração. Use **Sair** para trocar de perfil.

- **Profissional** vê apenas as próprias reservas. Selecione **Dia** ou **Semana**, navegue pelas setas ou escolha uma data. A semana vai de segunda a domingo. Toque em um dia da semana para abrir sua agenda diária.
- **Dono** vê as reservas de toda a equipe. Em **Cadastros**, crie serviços com duração e preço, vincule profissionais a serviços e defina expediente, pausa e folgas. Um novo profissional precisa de expediente para aparecer com horários livres. A alteração substitui os turnos dos dias marcados. Se uma reserva ativa ficar sem cobertura, a API rejeita a mudança inteira.

Em cada reserva, toque na linha para ver detalhes e ações. Confirme antes do início. Depois do fim, um atendimento confirmado pode ser concluído. A partir do início, uma reserva aberta pode ser marcada como falta. Para cancelar, respeite a antecedência definida pelo negócio. Cada alteração exige confirmação.

<p>
  <img src="docs/img/agenda.png" width="30%" align="top" alt="Agenda do profissional em um celular">
  <img src="docs/img/relatorios.png" width="68%" align="top" alt="Painel do dono com faturamento diário, atendimentos concluídos, taxa de faltas e ranking de serviços">
</p>

### Como conferir os relatórios

Em **Relatórios**, escolha 7 ou 30 dias ou informe duas datas e toque em **Aplicar**. O intervalo aceita até 366 dias, incluindo as duas datas. A data de início do atendimento no fuso do negócio determina em qual dia ele entra. O histórico fictício é carregado uma vez pelo perfil de demonstração, apenas para horários encerrados. Para rever dados antigos, ajuste o intervalo.

O [exemplo no celular](docs/img/relatorios-mobile.png) mostra o período de 5 a 11 de dezembro de 2026 na base local.

| Indicador | Cálculo com dados da demonstração |
| --- | --- |
| Faturamento bruto | 10 cortes com barba × R$ 70,00 + 9 cortes × R$ 45,00 = **R$ 1.105,00**. Só entram atendimentos concluídos, pelo preço gravado na reserva. |
| Mais vendidos | Corte e barba ocupa o primeiro lugar por quantidade, com 10 dos 19 atendimentos concluídos. |
| Taxa de faltas | 3 faltas ÷ (19 concluídos + 3 faltas) × 100 = **13,64%**. Sem resultados, o painel mostra 0% e indica que não há registros. |

Reservas agendadas, confirmadas e canceladas ficam fora dos três cálculos. O faturamento representa serviços prestados. O sistema não controla pagamentos. Toque nas barras para consultar valores ou abra **Ver valores por dia** para ler a tabela.

Na API, use o prefixo `/api/businesses/{slug}/staff` com o token da equipe. A consulta `GET /agenda?date=2026-12-11&week=true` retorna a semana da data informada. Somente o dono acessa `GET /report?from=2026-12-05&to=2026-12-11`, `GET /settings`, `POST /services`, `POST /professionals`, `PUT /hours` e `POST /time-off`.

## Interface e testes no navegador

O diretório `web/` reúne React, TypeScript e Vite. React Router identifica cada negócio pela URL. TanStack Query separa o catálogo e a disponibilidade por negócio, profissional, serviço e data. React Hook Form e Zod validam o login. Os tokens ficam na memória durante o fluxo.

Com a API em execução e o perfil `demo` ativo, use Node 24 e pnpm 11.25.0 na pasta `web/`. Execute `pnpm install --frozen-lockfile` e `pnpm dev`. O proxy usa a API na porta 8080 por padrão. Para usar outra porta, configure `API_ORIGIN` antes de iniciar o Vite.

Execute `pnpm check` para verificar ESLint, Prettier, Vitest e o build de produção. Com a interface e a API de demonstração disponíveis, instale o Chromium com `pnpm exec playwright install chromium` e rode `pnpm e2e`. Os testes emulam um Pixel 7 em outro fuso, verificam a reserva na agenda do profissional, provocam uma disputa por horário e comparam os relatórios com as reservas da equipe. Cada teste cancela a reserva que criou.

Em uma instalação de teste com banco descartável e dados iniciais, defina `E2E_DISPOSABLE_DB=true` antes de `pnpm e2e` para incluir o quinto cenário. Ele cria profissional, conta, serviço, expediente e folga e verifica os horários públicos. Esses cadastros ficam no banco de teste. O workflow Web habilita esse cenário na pilha temporária do Compose.

A imagem de capa da barbearia fictícia é uma fotografia de Mork nl, em domínio público, convertida para WebP. [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Barbershop_early_20th_century_(Amsterdam).jpg)

## Explore a API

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
| `dono@agendai.example` | Gerencia a agenda de toda a equipe, os cadastros e os relatórios da barbearia. |

Para testar outro papel, use o login da conta correspondente e troque o token em **Authorize**. Um usuário sem sessão recebe **401**. Uma operação indisponível para seu papel recebe **403**. Consultar uma reserva fora da agenda autorizada recebe **404**.

### Estados e prazo de cancelamento

Uma reserva começa como `scheduled`. O profissional responsável ou o dono pode usar **PATCH /api/businesses/{slug}/appointments/{id}/status** com o campo `status`. Antes do início, pode confirmar a reserva com `confirmed`. Ao fim, um atendimento confirmado pode passar a `completed`. A partir do início, um atendimento agendado ou confirmado pode passar a `no_show`.

O cancelamento de uma reserva agendada ou confirmada exige antecedência de duas horas por padrão, inclusive para a equipe. Cada negócio define esse prazo na coluna `business.cancellation_notice_minutes`. Repetir um cancelamento já aplicado devolve a reserva cancelada. A API calcula preço e duração a partir do serviço no momento da reserva. A identidade do cliente vem da sessão.

### Renovação da sessão

O login devolve um JWT de acesso com validade de 15 minutos e um token de renovação válido por sete dias. Envie `{"refreshToken":"<token recebido>"}` em **POST /api/auth/refresh** e guarde o novo par. Cada renovação consome o token anterior na mesma transação. As senhas são armazenadas com BCrypt e o banco guarda apenas o hash SHA-256 dos tokens de renovação.

O perfil local `demo` gera uma chave temporária se `JWT_SECRET_BASE64` estiver vazia. Nesse caso, reiniciar a aplicação invalida os JWTs de acesso emitidos anteriormente. O perfil `showcase` e ambientes sem perfil de demonstração exigem pelo menos 32 bytes aleatórios codificados em Base64.

## Hospedagem opcional da API

A configuração de [publicação](docs/PUBLICACAO.md) usa o perfil `showcase`. Os usuários fictícios compartilham as reservas. A vitrine mantém o fluxo do cliente, a agenda e os relatórios. A API bloqueia alterações de cadastros e o Swagger fica desabilitado. Use um banco exclusivo para a demonstração. A versão local oferece os três perfis completos.

## Como funciona

```mermaid
flowchart LR
  Client[Cliente] --> UI[React e TypeScript]
  Team[Profissional e dono] --> UI
  UI -->|/api| Proxy[NGINX ou Netlify]
  Proxy --> API[Spring MVC e Security]
  API --> Auth[Autenticação e renovação]
  API --> Availability[Disponibilidade]
  API --> Bookings[Reservas]
  API --> Staff[Agenda e gestão]
  Bookings --> Availability
  Availability --> Calculator[SlotCalculator]
  Availability --> DB[(PostgreSQL)]
  Bookings --> DB
  Staff --> DB
  Auth --> DB
```

O frontend React 19 usa TypeScript para representar os contratos da API. O TanStack Query isola a disponibilidade por negócio, profissional, serviço e data. No backend, Java 25 e Spring Boot concentram autenticação e transações. As consultas usam `JdbcClient` para deixar visíveis os filtros, bloqueios e agregações SQL. O Flyway versiona as tabelas e a carga de dados fictícios.

```mermaid
erDiagram
  BUSINESS ||--o{ PROFESSIONAL : emprega
  BUSINESS ||--o{ SERVICE : oferece
  PROFESSIONAL ||--o{ WORKING_PERIOD : trabalha
  PROFESSIONAL ||--o{ TIME_OFF : pausa
  PROFESSIONAL ||--o{ OFFERING : atende
  SERVICE ||--o{ OFFERING : integra
  OFFERING ||--o{ APPOINTMENT : reserva
  APP_ACCOUNT ||--o{ REFRESH_SESSION : renova
  APP_ACCOUNT o|--o{ APPOINTMENT : solicita
  BUSINESS o|--o{ APP_ACCOUNT : vincula
  PROFESSIONAL o|--o| APP_ACCOUNT : acessa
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

O [relatório de validação](docs/VALIDACAO.md) detalha o ambiente, os testes dos painéis, a cobertura por classe e os pontos ainda dependentes do Docker e da hospedagem.

## Decisões e próximos passos

- **Concorrência.** A API bloqueia a linha do profissional e recalcula a vaga antes de inserir. A restrição no PostgreSQL protege inclusive escritas fora da API. Reservas simultâneas do mesmo profissional esperam entre si, mesmo em datas diferentes.
- **Sessão.** Manter os tokens em memória evita persistência no navegador. Ao recarregar o painel, o usuário precisa entrar novamente.
- **Relatórios.** Agregar pelo preço contratado preserva o histórico. O valor mede serviços concluídos e não comprova entrada de dinheiro.

As próximas melhorias propostas são usar uma chave de idempotência na criação de reservas e isolar os dados de cada visitante da vitrine.

## Autor

João Pedro Neves de Siqueira. [Perfil no GitHub](https://github.com/JoaoNevesdeSiqueira)
