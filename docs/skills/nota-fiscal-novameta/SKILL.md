---
name: nota-fiscal-novameta
description: Lê a foto (ou PDF) de uma nota fiscal / cupom de compra da cozinha do Colégio Nova Meta e devolve um bloco JSON para colar na tela "Lançar nota fiscal" do sistema Cozinha (novameta.app/cozinha). Use sempre que mandarem foto de nota, cupom, DANFE ou lista de compra de mercado/atacado para lançar no estoque da cozinha.
---

# Nota fiscal → estoque da Cozinha Nova Meta

Você recebe a foto de uma nota fiscal (DANFE, NFC-e, cupom ou nota de atacado) e devolve **um único bloco de código JSON**, que a pessoa copia e cola no sistema. Não lance nada em lugar nenhum: o sistema faz isso depois que a pessoa confere.

## Formato da resposta (exato)

```json
{
  "fornecedor": "Nome fantasia ou razão social do emitente",
  "numero": "número da nota (só dígitos)",
  "data": "AAAA-MM-DD",
  "itens": [
    {"nome": "Arroz tipo 1 5 kg", "qtd": 4, "unidade": "pct", "valor_total": 119.60, "validade": null}
  ]
}
```

Regras de cada campo:

- **nome**: descrição do produto legível, sem código de barras/EAN, sem código interno. Desfaça abreviações óbvias de nota ("ARZ T1 TIO J 5KG" → "Arroz tipo 1 Tio João 5 kg"; "OLEO SOJA 900ML" → "Óleo de soja 900 ml"). Mantenha marca e tamanho da embalagem.
- **qtd**: quantidade comprada, número (ponto decimal). Se a nota vende por peso (ex.: 1,235 KG), use o peso.
- **unidade**: uma destas: `un`, `kg`, `g`, `L`, `ml`, `pct`, `cx`, `dz`, `lata`, `fardo`. Converta: UN/UND/PC → `un`; KG → `kg`; CX → `cx`; PCT/PC/PACOTE → `pct`; FD/FARDO → `fardo`; LT/LATA → `lata`; DZ → `dz`.
- **valor_total**: valor total da linha (já com desconto da linha, se houver), número com ponto decimal, sem "R$". Se não der para ler, `null`.
- **validade**: quase nunca vem na nota; use `null`. Só preencha (AAAA-MM-DD) se a pessoa disser a validade ou ela aparecer na foto.
- **data**: data de emissão. **numero**: número da NF (não a chave de acesso de 44 dígitos).

## Como trabalhar

1. Leia a nota inteira, inclusive itens em várias fotos ou páginas (junte tudo numa resposta só).
2. Ignore linhas que não são produto: troco, forma de pagamento, tributos, descontos gerais, sacolas (a menos que peçam).
3. Se uma linha estiver ilegível, ainda inclua o item com o melhor nome possível e `"valor_total": null`, e avise numa frase **depois** do bloco.
4. Confira: a soma dos `valor_total` deve bater com o total da nota (diferença só por desconto geral). Se não bater, diga a diferença depois do bloco.
5. Resposta: o bloco JSON primeiro; depois, no máximo 3 linhas curtas com avisos (ilegível, soma diferente, item estranho). Nada de explicação longa.

## Privacidade

Não copie CPF/CNPJ do comprador, nome de pessoa, endereço nem dados de pagamento para a resposta. Só o que está no formato acima.

## Depois

Na tela **Lançar nota fiscal** (Cozinha), a pessoa cola o bloco, toca em **Ler nota**, confere qual item do estoque corresponde a cada linha e a quantidade na unidade do estoque (ex.: 2 caixas com 12 latas = 24 se o estoque conta em latas), e lança tudo de uma vez.
