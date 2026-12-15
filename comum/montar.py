"""Monta o index.html de um sistema Nova Meta no padrão comum (Preact + htm, sem Node).

    python3 comum/montar.py manutencao
    python3 comum/montar.py cozinha
    python3 comum/montar.py limpeza
    python3 comum/montar.py curriculos
    python3 comum/montar.py trabalhe    (página pública, sem login)
    python3 comum/montar.py portal      (vai para o index.html da raiz)

Visual: tokens e componentes de uniforme/src/part1-style.html (fonte do design system) + comum/extra.css.
Escudo: uniforme/src/part6-logo.js. Código: comum/nucleo.js + <sistema>/src/*.js (em ordem de nome).
"""
import os, re, sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SISTEMAS = {
    'portal': {'titulo': 'Portal', 'carregando': 'Carregando…', 'saida': 'index.html'},
    'manutencao': {'titulo': 'Manutenção', 'carregando': 'Carregando o quadro…'},
    'cozinha': {'titulo': 'Cozinha', 'carregando': 'Carregando o estoque…'},
    'limpeza': {'titulo': 'Limpeza', 'carregando': 'Carregando a limpeza…'},
    'curriculos': {'titulo': 'Currículos', 'carregando': 'Carregando os currículos…'},
    'trabalhe': {'titulo': 'Trabalhe conosco', 'carregando': 'Carregando…', 'publica': True,
                 'descricao': 'Trabalhe no Colégio Nova Meta: escolha a área, responda algumas perguntas e envie seu currículo.'},
}

def ler(*p):
    return open(os.path.join(RAIZ, *p), encoding='utf-8').read()

def montar(nome):
    s = SISTEMAS[nome]
    estilo = ler('uniforme', 'src', 'part1-style.html')
    css = re.search(r'<style>(.*)</style>', estilo, re.S).group(1) + '\n' + ler('comum', 'extra.css')
    src = os.path.join(RAIZ, nome, 'src')
    js = '\n'.join([ler('comum', 'nucleo.js'), ler('uniforme', 'src', 'part6-logo.js')] +
                   [ler(nome, 'src', f) for f in sorted(os.listdir(src)) if f.endswith('.js')])
    robots = ('<meta name="description" content="' + s['descricao'] + '"><meta property="og:title" content="' + s['titulo'] + ' · Colégio Nova Meta"><meta property="og:description" content="' + s['descricao'] + '">') if s.get('publica') else '<meta name="robots" content="noindex">'
    out = f'''<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{s['titulo']} · Nova Meta</title>
<link rel="icon" type="image/png" href="/favicon.png"><link rel="apple-touch-icon" href="/icone-180.png">
<meta name="theme-color" content="#FFF200">{robots}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,600;0,9..144,700;0,9..144,900;1,9..144,600&family=Poppins:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600&display=swap">
<style>{css}</style>
</head><body>
<div id="app"><div class="gate"><div class="loading"><span class="spin"></span>{s['carregando']}</div></div></div>
<script src="https://cdn.jsdelivr.net/npm/htm@3.1.1/preact/standalone.umd.js"></script>
<script>if(!window.htmPreact){{document.write('<script src="https://unpkg.com/htm@3.1.1/preact/standalone.umd.js"><\\/script>');}}</script>
<script>
if(!window.htmPreact){{document.getElementById('app').innerHTML='<div class="gate"><p>Não foi possível carregar o sistema. Verifique a conexão e recarregue a página.</p></div>';}}
else{{
{js}
}}
</script>
</body></html>
'''
    open(os.path.join(RAIZ, s.get('saida', nome + '/index.html')), 'w', encoding='utf-8').write(out)
    open(os.path.join(RAIZ, nome, 'check.js'), 'w', encoding='utf-8').write('function __x(){\n' + js + '\n}')

if __name__ == '__main__':
    for n in (sys.argv[1:] or SISTEMAS):
        montar(n)
        print('ok', n)
