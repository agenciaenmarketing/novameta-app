# Histórico — Nova Meta Limpeza

## 15/12/2026 — Fase 1 (higienização dos banheiros)
- Sistema novo em `limpeza/` + `/api/limpeza`, no novameta.app com o login do Portal (substitui a Fase 0 em Apps Script).
- Papéis: Gestão, Supervisão, Equipe (conta do celular da limpeza). No celular, cada pessoa entra com nome + PIN (4–6 dígitos, bloqueio após 5 erros por 15 min; sessão de 12 h).
- QR por banheiro com chave aleatória (`?amb=ID&k=CHAVE`); regenerar invalida o antigo. Impressão em A5.
- Registro: 8 procedimentos (obrigatórios configuráveis, padrão 1–4), 1–3 fotos obrigatórias, aviso LGPD (só ambiente vazio, nunca pessoas).
- Status: no prazo / atrasada (horário limite 10:00 + tolerância) / extra / retroativa. Quadro do dia: realizada, pendente, atrasada, não realizada, dispensada.
- Supervisão valida ou reprova (reprovado pede refazer), dispensa dia/ambiente, lança retroativo, resolve ocorrências. Pendências aparecem no "O que fazer hoje" do Portal.
- Segredo do token do PIN gerado no banco (`lim_config.segredo`), nunca no repositório.

## Próximas fases
- Estoque do almoxarifado com lotes/FEFO; reposição e compras; e-mails; relatórios; folha de contingência em PDF.

## dez/2026 — pacote de alterações, seção 1
- Checklist editável (lim_procedimentos, ids 1–8 preservados): flag obrigatório por item, ordem, ativo; produto + quantidade para baixa automática.
- Registro só bloqueia quando falta item obrigatório; a mensagem lista os itens que faltam (tela e API).
- Estoque no motor comum api/nucleo/estoque.php (est_produtos/est_movimentos, bu = limpeza): entrada, saída, baixa automática, ajuste, perda; motivo e usuário em tudo; alerta por e-mail ao cruzar o mínimo (Configurações da Direção).
- Precisa comprar (zerados primeiro, sugestão ideal − atual, CSV e impressão/PDF, pedido feito → recebido gera entrada) e Consumo (por produto e banheiro, média diária, dias até zerar).
- Tipos de problema editáveis (lim_tipos_problema) com gera_tarefa_manutencao: cria tarefa na Manutenção (origem/origem_id) com foto, local e prioridade; a tarefa concluída fecha o problema e avisa quem reportou (api/nucleo/eventos.php).
- QR novo sem confirm() do navegador.
