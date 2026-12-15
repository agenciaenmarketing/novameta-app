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
