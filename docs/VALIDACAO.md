# Validação do Agendaí

## Abertura da demonstração em 15/12/2026

O teste do Pages bloqueia a API e confere que a tela inicial abre sem fazer nenhuma chamada ao servidor. Depois, seleciona a API e retorna à simulação. Outro cenário cobre a reserva e a agenda da equipe. Para a integração real, o teste com E2E_API_ORIGIN usa ?online=1.

## Teste complementar da demonstração publicada

Em 13/12/2026 o [GitHub Pages publicou a interface conectada](https://github.com/JoaoNevesdeSiqueira/agendai/actions/runs/49181404757). O Render compilou a imagem Docker da API com Java 25, o Flyway validou seis migrações no PostgreSQL do Neon e a verificação de saúde retornou `UP`. O Maven aprovou 20 testes locais, incluindo a validação da origem nas requisições CORS. O frontend passou nos sete testes de unidade, na análise estática e nos builds normal e Pages.

O Playwright emulou um Pixel 7 no fuso de Tóquio e abriu a URL pública. A reserva recebeu HTTP 201 da API do Render. O teste recarregou o comprovante, confirmou a presença como profissional, abriu a semana como dono, cancelou a reserva e consultou o relatório. Outros dois cenários verificaram a simulação sem chamadas à API e o acesso ao simulador pelo painel com a API indisponível.

Para repetir, execute em PowerShell a partir de `web/` com as dependências instaladas. O segundo comando de teste grava e cancela uma reserva compartilhada na base de demonstração.

```powershell
pnpm exec playwright install chromium
$env:WEB_ORIGIN = 'https://joaonevesdesiqueira.github.io/agendai/'
$env:E2E_PAGES = 'true'
pnpm exec playwright test tests/pages.spec.ts
$env:E2E_API_ORIGIN = 'https://agendai-api-jpneves.onrender.com'
pnpm exec playwright test tests/pages.spec.ts --timeout=150000
Remove-Item Env:WEB_ORIGIN, Env:E2E_PAGES, Env:E2E_API_ORIGIN
```

## Aplicação completa

Em 11/12/2026, uma cópia limpa de `git archive 56ca96a` passou nas verificações abaixo. A cópia continha apenas arquivos versionados. A instalação web usou o lockfile e o cache local de pacotes. O Maven Wrapper usou o repositório de dependências local. O banco de teste foi criado vazio e os cenários usaram esquemas separados da demonstração do usuário.

| Camada | Evidência local |
| --- | --- |
| API | 19 testes JUnit aprovados, zero ignorados. Spotless, JaCoCo e empacotamento do JAR aprovados. |
| Web | 7 testes Vitest aprovados. ESLint, Prettier, TypeScript, build Vite e build do Netlify aprovados. |
| Perfil local | 5 testes Playwright aprovados com o frontend compilado, NGINX, Spring Boot e PostgreSQL. |
| Vitrine | 1 teste Playwright aprovado. Reserva, comprovante, painel do dono e bloqueio das rotas administrativas com HTTP 403. OpenAPI retornou 404 na vitrine e 200 na demonstração local. |
| Configuração | Docker Compose 5.8.1 aceitou os dois perfis em `config --quiet`. Actionlint 1.7.12 aprovou os dois workflows. O Blueprint foi validado contra o [esquema do Render](https://render.com/schema/render.yaml.json). O TOML do Netlify foi lido e o build gerou as duas regras de proxy e navegação. |

## Ambiente e limites

Windows 11 Pro, Ryzen 5 5600, 32 GB de memória, Java Temurin 25.0.5.1, Maven 3.10.3, PostgreSQL 18.7, Node 24.24.0, pnpm 11.25.0 e NGINX 1.30.9 para Windows. O NGINX usou a configuração do projeto com diretório de arquivos estáticos, endereço da API e porta adaptados à execução local. O Playwright usou Chromium com emulação de Pixel 7 no fuso de Tóquio. A barbearia usa São Paulo.

O cenário da vitrine mediu **1,705 s** entre o início da navegação pela raiz e o comprovante visível na execução da cópia limpa. Um script selecionou corte, profissional, um dia futuro e o primeiro horário disponível, entrou com a conta fictícia, confirmou e cancelou a reserva depois da medição. A API e o banco já estavam no ar. É uma amostra automatizada local. Não mede leitura humana, rede pública ou inicialização a frio.

A validação de 11/12 ocorreu em uma máquina sem Docker Engine e WSL. Ela não cobriu Compose em execução, Testcontainers, CI remoto ou navegação em aparelho físico. O teste publicado de 13/12 cobre a hospedagem com navegador emulado.

## Cobertura de linhas

A regra de build exige pelo menos 70% **por classe** nas seis classes abaixo. Os cálculos usam `LINE_COVERED / (LINE_COVERED + LINE_MISSED)` de `api/target/site/jacoco/jacoco.csv`.

| Classe | Linhas cobertas | Cobertura |
| --- | ---: | ---: |
| SlotCalculator | 11/11 | 100% |
| AvailabilityService | 49/49 | 100% |
| BookingService | 79/85 | 92,94% |
| AuthService | 49/51 | 96,08% |
| DashboardService | 61/61 | 100% |
| ManagementService | 105/106 | 99,06% |
| **Conjunto de regras e serviços** | **354/363** | **97,52%** |

O total ponderado exclui controladores, configuração, registros de transporte e frontend. O relatório HTML completo fica em `api/target/site/jacoco/index.html`. O workflow API está configurado para guardar esse diretório no artefato `api-coverage`.

## Como repetir

Na raiz do repositório em PowerShell, com JDK 25, Node 24, pnpm 11.25.0 e Docker Engine para Linux, use um ambiente descartável sem dados de usuários. O identificador aleatório dos projetos separa os volumes do Compose local. Deixe as portas 8080 e 5173 livres.

```powershell
Push-Location api
.\mvnw.cmd -B -ntp clean verify
Pop-Location
Push-Location web
pnpm install --frozen-lockfile
pnpm check
pnpm exec playwright install chromium
Pop-Location
```

Com Docker indisponível, o Maven aceita `TEST_DB_URL`, `TEST_DB_USER` e `TEST_DB_PASSWORD` para um banco exclusivo de testes. Nesse caso o Testcontainers é dispensado. As instruções de inicialização nativa da API e da web estão no [README](../README.md#execução-local-com-java-e-postgresql).

### Demonstração local com cadastros

```powershell
$project = 'agendai-check-' + [guid]::NewGuid().ToString('N')
$env:AGENDAI_PROFILE = 'demo'
docker compose -p $project up --build --wait --wait-timeout 210
```

Confira o estado com `docker compose -p $project ps`. Só use a opção de cadastros depois de confirmar que o projeto de teste atende a porta 5173 e que `WEB_ORIGIN` aponta para ele.

```powershell
$env:WEB_ORIGIN = 'http://127.0.0.1:5173'
$env:E2E_DISPOSABLE_DB = 'true'
pnpm --dir web e2e
Remove-Item Env:E2E_DISPOSABLE_DB
docker compose -p $project down -v
```

O último comando exclui o volume desse projeto de teste. As cinco verificações cobrem reserva e recarga do comprovante, conflito de horário, confirmação pelo profissional e cancelamento pelo dono, reconciliação de relatórios e criação de profissionais, serviços, turnos, pausa e folga.

### Vitrine compartilhada

Em uma sessão PowerShell 7 separada, use uma chave aleatória temporária exclusiva deste teste.

```powershell
$project = 'agendai-show-' + [guid]::NewGuid().ToString('N')
$env:AGENDAI_PROFILE = 'showcase'
$env:JWT_SECRET_BASE64 = [Convert]::ToBase64String([System.Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
docker compose -p $project up --build --wait --wait-timeout 210
$env:WEB_ORIGIN = 'http://127.0.0.1:5173'
$env:E2E_SHOWCASE = 'true'
pnpm --dir web exec playwright test tests/showcase.spec.ts
docker compose -p $project down -v
Remove-Item Env:JWT_SECRET_BASE64, Env:AGENDAI_PROFILE, Env:E2E_SHOWCASE, Env:WEB_ORIGIN
```

Para verificar o pacote web antes de um deploy, use a origem real da API como orientado no [guia de publicação](PUBLICACAO.md). Em testes locais de geração, uma origem fictícia como `https://agendai-example.onrender.com` serve apenas para inspecionar `web/dist/_redirects` sem enviar requisições.
