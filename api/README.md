# API comum (PHP + MySQL)

Servida em `novameta.app/api`. Uma entrada (`index.php`); `nucleo/` (banco, sessão, migração), `passeios/` e `uniforme/` (rotas e regras de cada BU), `sql/` (esquema), `ferramentas/` (importação do Supabase), `testes/`.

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
  'anthropic_chave' => '',         // opcional; sem ela o app usa os textos padrão
];
```

## Dependências

`composer install --no-dev` em `api/` (SDK da Anthropic + Guzzle). `vendor/` não é versionado; vai no pacote de publicação sem `.git`, `tests` e `examples`.

## Publicação no Hostinger

Nunca publicar o site inteiro com `hostinger up .`: a pasta `cronograma-pedagogico/` do servidor não está no repositório. Subir só:
- `index.html`, `favicon.png` e `icone-180.png` do portal na raiz (login único: entra uma vez e vê todos os sistemas);
- `passeios/dist-hostinger/*` em `public_html/passeios/` (`npm run build:hostinger`);
- `uniforme/index.html`, `uniforme/manifest.webmanifest` e `uniforme/assets/` em `public_html/uniforme/` (`python3 uniforme/build.py` antes; sem `src/` e `tests/`);
- `api/` (com `vendor/`, sem `testes/` e `config.local.php`) em `public_html/api/`.

O esquema é criado sozinho na primeira chamada.

## Testes

`NM_DB_SOCKET=... NM_DB_PORTA=... api/testes/rodar.sh` — cria o banco `nm_teste`, sobe `php -S` e roda os testes de regras, login, convite, importação e IA (Passeios) e de permissões e sincronização (Uniforme).

Para abrir as BUs no navegador com a API local: `NOVAMETA_CONFIG=... php -S 127.0.0.1:8090 api/testes/servidor-dev.php` na raiz do repositório.
