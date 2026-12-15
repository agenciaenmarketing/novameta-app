# Histórico — Nova Meta Currículos

## 15/12/2026 — v1 (banco de talentos)
- Decisões: arquivo do currículo só no Google Drive; perguntas editáveis por área no sistema; só banco de talentos (sem etapas de seleção); áreas iniciais Professores, Administrativo, Apoio, Cozinha e Cantina.
- Formulário público em `/trabalhe/` (sem login): área → cargo → dados fixos (nome, e-mail, celular, nascimento, escolaridade, cidade, bairro, LinkedIn) + perguntas da área/cargo → arquivo (PDF, Word, JPG, PNG até 5 MB) → autorização LGPD. Rascunho guardado no aparelho.
- Ficha única por e-mail; cada envio vira uma inscrição com as respostas (guarda o texto da pergunta).
- Drive: OAuth com escopo `drive.file`, conectado pela gestão no sistema; refresh token no banco. Pastas `<raiz>/Área/Cargo`. Se o Drive falhar, o arquivo espera no servidor (PENDENTE) e sobe em "Enviar pendentes" ou ao conectar.
- Papéis: Gestão (tudo), Seleção (avalia, favorita, etiqueta, anota), Consulta.
- Antirrobô: campo escondido + limite de envios por hora por aparelho (hash do IP).
- LGPD: texto de autorização editável, prazo de guarda (24 meses), exclusão da ficha apaga os arquivos do Drive.

## 15/12/2026 — pacote dez/2026 (seção 4)
- Drive: situação na tela (conectado / desconectado / com erro / sem configuração) com a mensagem do erro, "Testar conexão" e "Reconectar". O último erro de envio fica gravado (`cur_config.drive_ultimo_erro`).
- Áreas: nova área **Cantina** (Atendente, Caixa) separada da Cozinha (migração automática uma vez).
- Perguntas: tipo **Arquivo (anexo)** (fica no servidor, abre em `/api/curriculos/arquivo?anexo=`) e flag **eliminatória** (`elimina_se`: opções separadas por `|` ou `<N`/`>=N` para número). Resposta eliminatória reprova sozinho e anota o motivo; o público não vê a regra.
- Funil: Novo → Triado → Entrevista → Aprovado / Reprovado / Banco de talentos, nota da entrevista (0–10); cada mudança vira anotação e auditoria.
- Ficha estruturada (`cur_candidatos.perfil`): experiências (empresa, cargo, início/fim, atividades, na área), formação, cursos, idiomas, habilidades, disponibilidade, pretensão, referências e resumo; tempo total e na área calculados sem contar sobreposição. "Extrair do currículo" usa a API do Claude quando há `anthropic_chave` no config do servidor (PDF, foto, .docx); campos vindos da extração ficam marcados "automático" até serem editados.
- Filtros novos: etapa, tempo de experiência, bairro, etiqueta.
- Candidatos de teste: um por área (`teste=1`, e-mail `@exemplo.invalid`, PDF de exemplo, respostas e ficha), criar/excluir em Configurações.
- Pendente: distância até o colégio (precisa de serviço de mapas).

## Pendências
- Configurar o acesso ao Google no servidor (`google_client_id/secret`, ver `api/README.md`) e conectar a conta.
- Futuro: e-mail de confirmação ao candidato (quando o envio de e-mail for liberado), etapas de seleção se precisar.
