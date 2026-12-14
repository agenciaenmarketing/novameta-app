import os
d=os.path.dirname(os.path.abspath(__file__))+'/src/'
o=os.path.dirname(os.path.abspath(__file__))+'/'
css=open(d+'part1-style.html').read()
js="\n".join(open(d+f).read() for f in ['part2-core.js','part3-ui.js','part6-logo.js','part5-novos.js','part7-mais.js','part8-acesso.js','part9-bluetooth.js','part4-ui.js'])
out='<!DOCTYPE html>\n<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">\n'+css+'''
</head><body>
<div id="app"><div class="gate"><div class="loading"><span class="spin"></span>Carregando uniformes…</div></div></div>
<script src="https://cdn.jsdelivr.net/npm/htm@3.1.1/preact/standalone.umd.js"></script>
<script>if(!window.htmPreact){document.write('<script src="https://unpkg.com/htm@3.1.1/preact/standalone.umd.js"><\\/script>');}</script>
<script>
if(!window.htmPreact){document.getElementById('app').innerHTML='<div class="gate"><p>Não foi possível carregar o sistema. Verifique a conexão e recarregue a página.</p></div>';}
else{
'''+js+'''
}
</script>
</body></html>
'''
open(o+'index.html','w').write(out)
open(o+'check.js','w').write("function __x(){\n"+js+"\n}")
