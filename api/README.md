# API comum (PHP + MySQL)

Servida em `novameta.app/api`. Uma entrada (`index.php`); `nucleo/` (banco, sessão, migração), `portal/` (pendências do dia, ficha do aluno e gestão de usuários: `usuarios*`, só administrador do Portal), `passeios/`, `uniforme/`, `manutencao/` e `cozinha/` (rotas e regras de cada BU), `sql/` (esquema), `ferramentas/` (importação do Supabase), `testes/`.

## Config (fora do repositório)

Arquivo `domains/novameta.app/config/novameta.php` no servidor (ou `NOVAMETA_CONFIG`, ou `api/config.local.php` em dev):

```php
<?php
return [
  'db_host' => '127.0.0.1', 'db_porta' => 3306,
  'db_nome' => '...', 'db_usuario' => '...', 'db_senha' => '...',
  'url_base' => 'https://novameta.app',   // links de convite/senha voltam para a BU que pediu (precisa ser a raiz para valer em todas)
  'cookie_seguro' => true,
  'admin_email' => '...',          // só este e-mail faz o primeiro cadastro (Direção)
  'email_remetente' => '...',      // From dos convites e recuperação de senha
  'mail_api_token'   => '...',     // token da API de e-mail Hostinger (só caixa nao-responda@)
  'mail_api_mailbox' => 'AC...',   // id da caixa nao-responda@novameta.app
  'anthropic_chave' => '',         // opcional; sem ela o app usa os textos padrão
  'google_client_id' => '...',     // Currículos: acesso ao Google Drive (ver abaixo)
  'google_client_secret' => '...',
];
```

### Google Drive dos Currículos (uma vez)
1. console.cloud.google.com → criar projeto "Nova Meta" → APIs e serviços → ativar **Google Drive API**.
2. Tela de consentimento OAuth: tipo Interno (Google Workspace) ou Externo; escopo `drive.file`. Em Externo, publique o app ("Em produção") para o acesso não expirar em 7 dias.
3. Credenciais → ID do cliente OAuth → Aplicativo da Web → URI de redirecionamento: `https://novameta.app/api/curriculos/drive_retorno`.
4. Copie ID e chave secreta para o config acima. Depois, no sistema: Currículos → Drive e configurações → Conectar Google Drive (com a conta dona da pasta).
O sistema só enxerga o que ele mesmo criou no Drive. Sem conexão, os arquivos esperam no servidor (fora do public_html) e sobem ao conectar.

## Dependências

`composer install --no-dev` em `api/` (SDK da Anthropic + Guzzle). `vendor/` não é versionado; vai no pacote de publicação sem `.git`, `tests` e `examples`.

## Publicação no Hostinger

Sempre pelo script, a partir de `main` limpo e igual a `origin/main`:

```
NM_UP_URL=... NM_UP_AUTH=... NM_UP_REST=... scripts/publicar.sh passeios|uniforme|manutencao|cozinha|api|portal
scripts/publicar.sh voltar passeios      # desfaz a última publicação
```

As três variáveis vêm de `hosting_files_generate-upload-url` (conector Hostinger) e expiram: gere de novo a cada publicação.

O script monta o pacote (build, `vendor/` sem `.git`/`tests`/`examples`, `VERSAO.txt` com commit e data), sobe um zip e um instalador de uso único (`scripts/instalador.php`, com token, que se apaga). O instalador guarda a versão anterior em `versoes/<alvo>-<data>` (fora de `public_html`, mantém as 3 últimas) e troca a pasta inteira. No fim o script confere `/passeios/`, `/uniforme/`, `/api/saude`, `/` e `/cronograma-pedagogico/`.

Nunca publicar o site inteiro com `hostinger up .`: a pasta `cronograma-pedagogico/` do servidor não está no repositório.

**Quem publica:** só uma sessão por BU. `/passeios` só pela sessão Passeios CNM; `/uniforme` só pela sessão Uniforme CNM. Nada sobe sem estar em `main`.

## Backup e monitor

- **Backup diário do banco:** cron do Hostinger às 03:41 (UTC) roda `php public_html/api/ferramentas/backup.php`, que grava `domains/novameta.app/backups/novameta-AAAAMMDD-HHMM.sql.gz` (fora do `public_html`, só o dono lê) e mantém 14 dias. Além disso o Hostinger faz a cópia semanal da conta (terças).
- **Restaurar:** `zcat novameta-....sql.gz | mysql <banco>`. Testar sempre num banco de cópia antes de mexer no de produção.
- **Monitor:** `.github/workflows/monitor.yml` confere o site de hora em hora; se falhar, o GitHub manda e-mail para quem cuida do repositório.

O esquema é criado sozinho na primeira chamada.

## Testes

`NM_DB_SOCKET=... NM_DB_PORTA=... api/testes/rodar.sh` — cria o banco `nm_teste`, sobe `php -S` e roda os testes de regras, login, convite, importação e IA (Passeios) e de permissões e sincronização (Uniforme).

Para abrir as BUs no navegador com a API local: `NOVAMETA_CONFIG=... php -S 127.0.0.1:8090 api/testes/servidor-dev.php` na raiz do repositório.
