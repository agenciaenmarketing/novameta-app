# Registro de decisões técnicas

## Fase 0

**`src/server/schema.js` (arquivo adicional, fora da lista original do prompt).**
Centraliza a definição de todas as abas (cabeçalhos, chave primária, geração de id)
usada tanto por `setup.js` (criação/seed) quanto por `db.js` (leitura/escrita). Sem
esse arquivo, os nomes de coluna ficariam duplicados/hardcoded em dois lugares —
contra a regra de "nenhum parâmetro hardcoded" e de mapeamento por cabeçalho.

**`appsscript.json` mora em `src/`, não na raiz.** O clasp exige que o manifesto
esteja dentro do `rootDir`. `rootDir` é `./src`.

**`.clasp.json` não é versionado.** Ele guarda o `scriptId`, que é específico da
conta institucional que vai rodar `clasp create`. Versionamos `.clasp.json.example`
como modelo; o real é gerado localmente (passo a passo em `INSTALACAO.md`).

**Logo oficial ainda não recebido.** `src/client/logo.html` usa um SVG placeholder
(escudo amarelo com "N"/"M") nas cores da marca. Quando o arquivo
`LOGO_COLORIDO_-_SEM_FUNDO.png` for enviado, ele deve ser embutido em base64 dentro
de `logo.html` (Data URI), substituindo o SVG — mantém a regra de não depender de
hospedagem externa.

**Proteção de abas usa `setWarningOnly(true)`, não bloqueio total.** O prompt pede
"proteger contra edição manual" mas também que o Admin mantenha o sistema sozinho —
um bloqueio rígido (`removeEditors`) impediria recuperação manual de emergência pelo
próprio Admin. Optamos por aviso, documentado em `INSTALACAO.md`: editar direto na
planilha é possível, mas fura a auditoria.

**Geração de PIN, autenticação, telas e triggers ficam para as Fases 1–5**, conforme
o roteiro de fases do prompt. Fase 0 entrega só a fundação (planilha, abas, seeds,
`db.js`, `config.js`, Web App esqueleto).
