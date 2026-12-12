# Lançamento — Supabase + Vercel

Tempo estimado: 30 minutos. Use uma conta institucional (ex.: `sistemas@colegionovameta.com.br`), não pessoal.

## 1. Supabase (banco e login)

1. Em <https://supabase.com>, **New project** (separado do de passeios). Nome: `nova-meta-uniformes`. Região: **South America (São Paulo)**. Guarde a senha do banco.
2. **SQL Editor → New query**: cole todo o conteúdo de `supabase/instalar.sql` e clique em **Run**.
   Deve terminar com "Success". Isso cria tabelas, regras de acesso e o catálogo (24 produtos e 3 fornecedores).
3. **Edge Functions → Deploy a new function → Via Editor**:
   - Nome: `admin-usuarios`
   - Cole o conteúdo de `supabase/functions/admin-usuarios/index.ts` e clique em **Deploy**.
   - (É ela que permite à direção convidar, trocar perfil e desativar usuários.)
4. **Project Settings → API**: copie a **Project URL** e a chave **anon / publishable**. Vão para a Vercel.
5. **Authentication → URL Configuration**: depois do passo 2 da Vercel, coloque o endereço do site em **Site URL** e em **Redirect URLs** (ex.: `https://uniformes-novameta.vercel.app`).
6. (Recomendado) **Authentication → Emails → SMTP**: configure o e-mail da escola para os convites não caírem no spam.

## 2. Vercel (site)

1. Em <https://vercel.com>, **Add New → Project** e importe o repositório `colegionovameta-limpeza`.
2. **Root Directory**: `uniformes`. Framework: **Vite** (detecta sozinho).
3. **Environment Variables**:
   - `VITE_SUPABASE_URL` = Project URL do passo 1.4
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = chave anon/publishable do passo 1.4
4. **Deploy**. Em **Settings → Git → Production Branch**, use o branch onde está o sistema (`claude/jolly-albattani-ev9995`) ou o branch principal depois do merge.
5. Volte ao passo 1.5 com o endereço gerado.

## 3. Primeiro acesso

1. Abra o site → **Primeiro acesso? Criar conta** com o e-mail da direção. Confirme o e-mail recebido.
   O primeiro cadastro vira **Direção** automaticamente.
2. **Configurações**: CNPJ, endereço, telefone, e-mail e rodapé do recibo.
3. **Produtos e preços**: confira os preços e preencha os custos (confecção, bordado…). **Fornecedores**: confira e-mails e prazos; cadastre o fornecedor do bordado.
4. **Alunos → Importar planilha**: exportação do SophiA (CSV ou Excel).
5. **Estoque → Fazer contagem**: digite o que há na prateleira (só a direção faz).
6. **Usuários → Convidar**: os funcionários da secretaria como **Vendedor**. Cada um recebe um e-mail para criar a senha.

## Conferência rápida

- Vendedor entra e vê: Nova venda, Encomendas, Histórico, Estoque, Alunos, Fornecedores, Prazos.
- No celular/tablet aparece só a Nova venda.
- Faça uma venda de teste, imprima o recibo e depois cancele a venda no Histórico.

## Impressora térmica Bluetooth (recibo)

1. Ligue a impressora e pareie no Bluetooth do celular/computador.
2. No site publicado (endereço da Vercel, com https), abra pelo **Google Chrome**.
3. Na venda, ao lado de **Imprimir recibo**, escolha:
   - **Bluetooth 58 mm (direto)**: o Chrome mostra a lista; escolha a impressora. Funciona com impressoras BLE.
   - **Bluetooth 58 mm pelo app RawBT** (Android): instale o RawBT na Play Store, selecione a impressora nele uma vez. Use se a opção direta não encontrar a impressora.
4. iPhone não imprime por Bluetooth pelo navegador; use um Android ou computador.
