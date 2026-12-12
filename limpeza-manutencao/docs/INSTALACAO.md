# Instalação — Fase 0

## 1. Conta dona do projeto

**Recomendado:** criar/usar uma conta institucional (ex.: `sistemas@colegionovameta.com.br`),
não uma conta pessoal, para o sistema não depender de uma pessoa específica. Essa
conta será:
- Dona do projeto Apps Script e da planilha `BD_Higienizacao`;
- Quem executa o Web App (`executeAs: USER_DEPLOYING` em `src/appsscript.json`);
- Dona das pastas no Drive.

## 2. Preparar o ambiente local

```
git clone <repo>
cd novameta-app/limpeza-manutencao
npm install
npx clasp login   # autentica com a conta institucional
```

## 3. Criar o projeto Apps Script

```
npx clasp create --type webapp --title "Higienização Nova Meta" --rootDir ./src
```

Isso gera um `.clasp.json` real (ignorado pelo git — veja `.clasp.json.example` como
modelo). Confirme que `rootDir` aponta para `./src`.

## 4. Enviar o código

```
npm run push
```

## 5. Rodar o setup

No editor do Apps Script (abra com `npx clasp open`), selecione a função `setup` e
rode manualmente (Executar → setup). Autorize os escopos pedidos.

`setup()` é **idempotente**: cria a planilha `BD_Higienizacao`, todas as abas do
esquema, as pastas do Drive (`Fotos`, `Relatorios`, `QR Codes`, `Backups`) e os dados
iniciais (Config, Procedimentos, Ambientes, Produtos, ProcedimentoProduto). Rodar de
novo não duplica nada — os IDs de planilha/pastas ficam salvos em Script Properties e
os seeds são inseridos por upsert de chave.

## 6. Publicar o Web App

No editor: Implantar → Nova implantação → Aplicativo da web.
- **Executar como:** Eu (a conta institucional)
- **Quem tem acesso:** Qualquer pessoa em `colegionovameta.com.br`

Guarde a URL de implantação — ela é o link usado nos QR Codes e nos e-mails.

## 7. Compartilhamento

A planilha `BD_Higienizacao` e as pastas do Drive ficam compartilhadas **apenas com
o Admin**. Equipe e supervisão acessam somente pelo Web App. As abas da planilha têm
proteção de aviso (`setWarningOnly`) — editar diretamente na planilha é possível mas
fura a auditoria (os campos `criado_por`/`atualizado_por` não são preenchidos e a
ação não fica em `Auditoria`).

---

Os passos das fases seguintes (checklist de go-live completo, manuais de uso) são
adicionados a este documento conforme cada fase é entregue.
