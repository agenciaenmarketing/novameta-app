# Histórico — Base comum (portal, login, alunos)

## 12/12/2026 — primeira versão
- API PHP + MySQL em `api/`, portal em `index.html` + `portal/`.
- Login individual por e-mail e senha. O primeiro cadastro (banco vazio) vira Direção geral.
- Direção geral cria usuários e escolhe o perfil em cada BU (Direção, Secretaria, Consulta). A senha provisória aparece uma vez; a pessoa troca no primeiro acesso.
- Desativar usuário exige motivo e derruba a sessão na hora. Ninguém tira o próprio acesso de Direção geral; sempre sobra pelo menos uma.
- Alunos: importação da planilha do SophiA (xlsx/csv) no navegador, reconhecendo os nomes de coluna mais comuns. Atualiza por matrícula, campo vazio não apaga dado, opção de desativar quem saiu.
- Auditoria de tudo (quem, quando, motivo, dados de antes e depois), visível na aba Histórico da Direção geral.

## Publicar no Hostinger (uma vez)
1. hPanel → Bancos de dados → MySQL: criar banco e usuário.
2. phpMyAdmin → banco → Importar → `api/sql/001_base_comum.sql`.
3. Gerenciador de arquivos: criar `novameta-config.php` na pasta do usuário (acima de `public_html`), copiando `api/config.exemplo.php` com os dados do passo 1.
4. Publicar o repositório (`hostinger up`), abrir novameta.app e fazer o primeiro acesso com o e-mail da Direção.

## Pendências
- Confirmar os nomes das colunas da exportação real do SophiA (o portal mostra as colunas reconhecidas antes de importar).
- Backup diário do banco (Hostinger faz backup automático; conferir o plano).
- Recuperação de senha por e-mail (hoje a Direção redefine).
