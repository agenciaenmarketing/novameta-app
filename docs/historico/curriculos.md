# Histórico — Nova Meta Currículos

## 15/12/2026 — v1 (banco de talentos)
- Decisões: arquivo do currículo só no Google Drive; perguntas editáveis por área no sistema; só banco de talentos (sem etapas de seleção); áreas iniciais Professores, Administrativo, Apoio, Cozinha e Cantina.
- Formulário público em `/trabalhe/` (sem login): área → cargo → dados fixos (nome, e-mail, celular, nascimento, escolaridade, cidade, bairro, LinkedIn) + perguntas da área/cargo → arquivo (PDF, Word, JPG, PNG até 5 MB) → autorização LGPD. Rascunho guardado no aparelho.
- Ficha única por e-mail; cada envio vira uma inscrição com as respostas (guarda o texto da pergunta).
- Drive: OAuth com escopo `drive.file`, conectado pela gestão no sistema; refresh token no banco. Pastas `<raiz>/Área/Cargo`. Se o Drive falhar, o arquivo espera no servidor (PENDENTE) e sobe em "Enviar pendentes" ou ao conectar.
- Papéis: Gestão (tudo), Seleção (avalia, favorita, etiqueta, anota), Consulta.
- Antirrobô: campo escondido + limite de envios por hora por aparelho (hash do IP).
- LGPD: texto de autorização editável, prazo de guarda (24 meses), exclusão da ficha apaga os arquivos do Drive.

## Pendências
- Configurar o acesso ao Google no servidor (`google_client_id/secret`, ver `api/README.md`) e conectar a conta.
- Futuro: e-mail de confirmação ao candidato (quando o envio de e-mail for liberado), etapas de seleção se precisar.
