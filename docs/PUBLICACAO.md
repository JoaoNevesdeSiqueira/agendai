# Publicação da demonstração do Agendaí

## GitHub Pages em uso

A [demonstração publicada](https://joaonevesdesiqueira.github.io/agendai/) usa HTTPS e rotas por fragmento. A interface consulta a API do Render com `PUBLIC_WEB_ORIGIN=https://joaonevesdesiqueira.github.io` configurado no servidor. O Spring Boot usa o perfil `showcase` e uma conexão TLS direta ao PostgreSQL do Neon. A publicação no Render é manual pelo repositório público, com a raiz `api`, Dockerfile padrão e verificação em `/actuator/health`.

Para gerar os arquivos em `web/`, execute em PowerShell depois dos outros builds, pois o build normal limpa `dist`.

```powershell
pnpm install --frozen-lockfile
$env:VITE_API_ORIGIN = 'https://agendai-api-jpneves.onrender.com'
pnpm run build:pages
Remove-Item Env:VITE_API_ORIGIN
```

Publique o conteúdo de `web/dist/pages/` na raiz da branch `gh-pages` junto com um arquivo vazio `.nojekyll`. O caminho base é `/agendai/`. A origem HTTPS é pública. Mantenha senhas e chaves exclusivamente no servidor.

O parâmetro [`?local=1`](https://joaonevesdesiqueira.github.io/agendai/?local=1) antes do fragmento seleciona a simulação no navegador. O mesmo modo é usado em builds Pages sem `VITE_API_ORIGIN`. Se o servidor demorar ou falhar, o visitante pode escolher o simulador. A tela identifica esse modo, que mantém as reservas separadas e não sincroniza dados com a API.

## Como reproduzir a infraestrutura

Este guia prepara uma vitrine de portfólio com dados fictícios. A conta do cliente é compartilhada e a equipe consegue alterar as reservas dessa conta. Qualquer visitante pode agir sobre reservas de demonstração. Use uma base exclusiva, sem dados pessoais, senhas reais de clientes ou acesso a outro ambiente.

## 1. Validar antes de publicar

Na raiz do repositório, confirme que a árvore está limpa e que as portas 5173 e 8080 estão disponíveis. Com o Docker Engine para contêineres Linux, execute em PowerShell:

```powershell
git status --short
docker compose config --quiet
docker compose up --build --wait --wait-timeout 210
docker compose ps
Invoke-RestMethod http://127.0.0.1:8080/actuator/health
Invoke-RestMethod http://127.0.0.1:5173/api/businesses/barbearia-demo/catalog
```

Espere o estado `UP` e o catálogo com a barbearia. Acesse [a agenda](http://127.0.0.1:5173/agendar/barbearia-demo) e [o painel](http://127.0.0.1:5173/painel/barbearia-demo). Se a inicialização falhar, veja `docker compose logs --tail 100`. Use `docker compose down` para parar mantendo o volume. As verificações detalhadas estão em [VALIDACAO.md](VALIDACAO.md).

## 2. Criar o repositório e verificar a integração contínua

Os modelos em [ci/](../ci/) estão inativos. Para ativar o GitHub Actions com uma conta autorizada a gerenciar workflows, mova os dois arquivos YAML para `.github/workflows/` e envie a alteração.

Os comandos seguintes criam um repositório público e enviam o código. Execute-os apenas quando decidir publicar. Eles pressupõem que o repositório ainda não existe, que não há controle remoto local e que o GitHub CLI está autenticado na conta indicada.

```powershell
gh auth status
git remote -v
gh repo create JoaoNevesdeSiqueira/agendai --public --source=. --remote=origin --description "Agendamento para pequenos negócios com agenda da equipe, reservas e relatórios"
git push -u origin main
gh repo edit JoaoNevesdeSiqueira/agendai --add-topic java,spring-boot,postgresql,react,typescript,docker,playwright
gh run list --branch main
```

No GitHub, confira os workflows **API** e **Web** na aba Actions. Abra as execuções do commit publicado, confira os testes e baixe o artefato `api-coverage`. Ative os alertas do Dependabot. Configure uma regra para a branch principal com as verificações de API e Web após a primeira execução bem-sucedida. Bloqueie exclusões e pushes forçados. Só então inclua os badges reais das duas execuções no README usando **Create status badge** no menu de cada workflow. Veja [GitHub CLI](https://cli.github.com/manual/gh_repo_create) e [configurações do repositório](https://cli.github.com/manual/gh_repo_edit).

## 3. Banco dedicado no Neon

Crie um projeto PostgreSQL para a demonstração. Escolha uma região próxima à da API. No painel de conexão, selecione uma conexão direta para as migrações Flyway e guarde separadamente host, banco, usuário e senha. O banco deve estar vazio e permitir a extensão [btree_gist](https://neon.com/docs/extensions/btree_gist). Consulte o [guia de conexão](https://neon.com/docs/connect/connect-from-any-app).

A URL JDBC segue o formato `jdbc:postgresql://HOST/BANCO?sslmode=verify-full&sslfactory=org.postgresql.ssl.DefaultJavaSSLFactory`. Substitua HOST e BANCO. O driver usa o repositório de certificados da JVM. Mantenha usuário e senha fora da URL. Veja a [documentação de TLS do pgJDBC](https://jdbc.postgresql.org/documentation/ssl/).

## 4. API no Render

Use **New → Blueprint** e selecione o repositório. O [render.yaml](../render.yaml) define o Dockerfile, o contexto de build, o perfil `showcase`, o limite de heap, a verificação de saúde e a publicação automática após a aprovação do CI. Veja a [especificação de Blueprint](https://render.com/docs/blueprint-spec).

Preencha os campos solicitados pelo Render na primeira configuração.

| Chave | Valor |
| --- | --- |
| `DB_URL` | URL JDBC da etapa 3 |
| `DB_USER` e `DB_PASSWORD` | Credenciais exclusivas do banco de demonstração |
| `JWT_SECRET_BASE64` | Chave diferente por ambiente, gerada com 32 bytes aleatórios em Base64 |

Para gerar a chave no PowerShell 7, execute localmente e transfira o resultado diretamente ao campo secreto do Render. Não compartilhe o valor nem o guarde no Git.

```powershell
[Convert]::ToBase64String([System.Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
```

A aplicação lê a porta de `PORT`. Aguarde o primeiro build, copie a origem HTTPS fornecida e confira o estado e o perfil antes de configurar o frontend.

```powershell
$api = Read-Host "Origem https do Render sem barra final"
(Invoke-RestMethod "$api/actuator/health").status
(Invoke-RestMethod "$api/api/businesses/barbearia-demo/catalog").showcase
```

Os resultados esperados são `UP` e `True`. A vitrine exige a chave, desativa o Swagger e impede os cadastros inclusive pela API. Mantenha o perfil local `demo` restrito ao desenvolvimento. Os históricos fictícios são gravados uma vez na migração inicial.

## 5. Alternativa de frontend no Netlify

Importe o mesmo repositório e a branch `main`. Defina apenas `PUBLIC_API_ORIGIN` com a origem HTTPS real do Render, sem caminho ou credenciais. Confirme os valores de [netlify.toml](../netlify.toml). A base é `web`, o comando é `pnpm run build:netlify` e a publicação usa `dist` relativo à base. O [gerenciador de pacotes](https://docs.netlify.com/build/configure-builds/manage-dependencies/) é selecionado pelo lockfile e pelo campo `packageManager`.

O build recusa uma origem ausente ou fora de HTTPS em `onrender.com`. Ele gera `dist/_redirects` para encaminhar `/api/*` à API e recarregar as rotas da aplicação React. A ordem é importante. Consulte [rewrites e proxy](https://docs.netlify.com/manage/routing/redirects/rewrites-proxies/). A troca da origem exige um novo build. Os segredos do banco e do JWT ficam apenas no Render.

## 6. Aceite online e versão

1. Abra a URL do Netlify em janela privada. Verifique `/api/businesses/barbearia-demo/catalog`, a página `/agendar/barbearia-demo` e o acesso direto a `/painel/barbearia-demo`. Atualize cada rota.
2. Escolha **Corte**, **Alex** e um horário futuro com mais de duas horas de antecedência. Use a conta de demonstração. Compare o número e o horário do comprovante com a agenda do profissional. Cancele a reserva de teste.
3. No painel do dono, confira o gráfico e a ausência da aba de cadastros. Use o intervalo do primeiro deploy se o histórico tiver saído dos últimos sete dias.
4. Cronometre a primeira visita e uma segunda visita. O [plano gratuito do Render](https://render.com/docs/free) pode suspender a API depois de 15 minutos sem tráfego. O retorno pode levar cerca de um minuto. Verifique as cotas dos três provedores antes de habilitar cobrança.
5. Adicione o link efetivamente testado à descrição do repositório, ao README e ao perfil. Envie a tag somente após verificar que aponta para o commit aprovado.

```powershell
git show --no-patch v1.0.0
git push origin refs/tags/v1.0.0
gh release create v1.0.0 --verify-tag --title "Agendaí 1.0.0" --notes-file CHANGELOG.md
```

Para uma verificação automatizada opcional em uma vitrine de teste, rode em `web/` com o Chromium do Playwright instalado. O cenário cria uma reserva real na base fictícia e a cancela ao final.

```powershell
$env:WEB_ORIGIN = Read-Host "Origem https do Netlify"
$env:E2E_SHOWCASE = 'true'
pnpm exec playwright test tests/showcase.spec.ts
Remove-Item Env:WEB_ORIGIN, Env:E2E_SHOWCASE
```

## Operação e retorno à versão anterior

Em caso de falha, confira primeiro o health check, o log de migrações e o catálogo via proxy. Se apenas o frontend falhar, restaure o último deploy funcional do Netlify. Se o problema for na API, volte ao build anterior compatível com o esquema do banco. Faça backup antes de migrar e ensaie a restauração em uma cópia. Mantenha migrações já aplicadas intactas. Para reiniciar a vitrine, aponte a API para outro banco vazio e exclusivo e valide os dados antes de desativar o anterior.

A vitrine compartilha usuários e grava reservas persistentes. Para atender clientes reais ainda seriam necessários contas individuais, recuperação de acesso, limitação de uso, gestão de dados pessoais e uma política de retenção e backup.
