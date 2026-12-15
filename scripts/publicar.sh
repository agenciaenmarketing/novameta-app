#!/usr/bin/env bash
# Publica uma parte do novameta.app no Hostinger, sempre a partir do main, guardando a versão anterior.
#
#   scripts/publicar.sh passeios|uniforme|manutencao|cozinha|limpeza|curriculos|trabalhe|api|portal          publica
#   scripts/publicar.sh voltar passeios|uniforme|manutencao|cozinha|limpeza|curriculos|trabalhe|api|portal   volta à versão anterior
#
# Precisa das credenciais de envio do Hostinger (hosting_files_generate-upload-url, valem algumas horas):
#   NM_UP_URL=https://srvNNNN-files.hstgr.io/rest/.../api/tus/public_html NM_UP_AUTH=... NM_UP_REST=...
# Regras: só publica do main sem alterações locais; nunca o site inteiro (cronograma-pedagogico/ não está aqui).
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
SITE="${NM_SITE:-https://novameta.app}"

modo=publicar
if [ "${1:-}" = voltar ]; then modo=voltar; shift; fi
alvo="${1:-}"
case "$alvo" in passeios|uniforme|manutencao|cozinha|limpeza|curriculos|trabalhe|api|portal) ;; *) echo "Uso: $0 [voltar] passeios|uniforme|manutencao|cozinha|limpeza|curriculos|trabalhe|api|portal"; exit 1 ;; esac
: "${NM_UP_URL:?defina NM_UP_URL}" "${NM_UP_AUTH:?defina NM_UP_AUTH}" "${NM_UP_REST:?defina NM_UP_REST}"

cd "$RAIZ"
if [ "$modo" = publicar ] && [ -z "${NM_PERMITIR_BRANCH:-}" ]; then
  [ "$(git rev-parse --abbrev-ref HEAD)" = main ] || { echo "Publique a partir do main (NM_PERMITIR_BRANCH=1 para forçar)."; exit 1; }
  [ -z "$(git status --porcelain)" ] || { echo "Há alterações não salvas no git."; exit 1; }
  git fetch -q origin main && [ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] || { echo "O main local não é igual ao do GitHub."; exit 1; }
fi
VERSAO="$(git rev-parse --short HEAD) $(date -u +%Y-%m-%dT%H:%MZ)"

TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
P="$TMP/pacote"; mkdir -p "$P"
if [ "$modo" = publicar ]; then
  case "$alvo" in
    passeios)
      (cd passeios && npm run -s build:hostinger >/dev/null)
      cp -r passeios/dist-hostinger "$P/passeios"; cp passeios/public/.htaccess "$P/passeios/" ;;
    uniforme)
      python3 uniforme/build.py >/dev/null
      [ -z "$(git status --porcelain uniforme/index.html)" ] || { echo "uniforme/index.html mudou ao montar: salve no git antes."; exit 1; }
      mkdir "$P/uniforme"; cp -r uniforme/index.html uniforme/manifest.webmanifest uniforme/assets "$P/uniforme/" ;;
    api)
      rsync -a --exclude testes --exclude config.local.php --exclude vendor --exclude README.md --exclude .gitignore api/ "$P/api/"
      if [ -d api/vendor ]; then rsync -a --exclude .git --exclude tests --exclude examples api/vendor/ "$P/api/vendor/"; fi ;;
    manutencao|cozinha|limpeza|curriculos|trabalhe)
      python3 comum/montar.py "$alvo" >/dev/null
      [ -z "$(git status --porcelain "$alvo/index.html")" ] || { echo "$alvo/index.html mudou ao montar: salve no git antes."; exit 1; }
      mkdir "$P/$alvo"; cp "$alvo/index.html" "$alvo/.htaccess" "$P/$alvo/" ;;
    portal)
      python3 comum/montar.py portal >/dev/null
      [ -z "$(git status --porcelain index.html)" ] || { echo "index.html mudou ao montar: salve no git antes."; exit 1; }
      cp index.html favicon.png icone-180.png "$P/"; cp .htaccess.portal "$P/.htaccess" ;;
  esac
  [ "$alvo" = portal ] || echo "$VERSAO" > "$P/$alvo/VERSAO.txt"
  (cd "$P" && zip -qr "$TMP/pacote-$alvo.zip" .)
fi

TOKEN="$(openssl rand -hex 24)"
sed -e "s/__TOKEN__/$TOKEN/" -e "s/__ALVO__/$alvo/" -e "s/__MODO__/$modo/" scripts/instalador.php > "$TMP/instalar-$alvo.php"

enviar() { # arquivo local → public_html/<nome>
  local f="$1" n; n="$(basename "$1")"; local s; s=$(stat -c%s "$f")
  local h=(-H "X-Auth: $NM_UP_AUTH" -H "X-Auth-Rest: $NM_UP_REST" -H "Tus-Resumable: 1.0.0")
  [ "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$NM_UP_URL/$n?override=true" "${h[@]}" -H "Upload-Length: $s" -H "Upload-Offset: 0")" = 201 ] || { echo "ERRO ao criar $n"; exit 1; }
  local off; off=$(curl -s -D - -o /dev/null -X PATCH "$NM_UP_URL/$n?override=true" "${h[@]}" -H "Content-Type: application/offset+octet-stream" -H "Upload-Offset: 0" --data-binary "@$f" | tr -d '\r' | awk -F': ' 'tolower($1)=="upload-offset"{print $2}')
  [ "$off" = "$s" ] || { echo "ERRO: $n chegou incompleto ($off de $s bytes)"; exit 1; }
}
[ "$modo" = publicar ] && enviar "$TMP/pacote-$alvo.zip"
enviar "$TMP/instalar-$alvo.php"
saida="$(curl -s "$SITE/instalar-$alvo.php?t=$TOKEN")"
echo "$saida"
echo "$saida" | grep -q '^FIM$' || { echo "A instalação não terminou. Confira o site."; exit 1; }

# Conferência: páginas no ar e o JS que o index aponta existe de verdade.
falhou=0
for u in /passeios/ /uniforme/ /manutencao/ /cozinha/ /limpeza/ /curriculos/ /trabalhe/ /api/saude / /cronograma-pedagogico/; do
  c=$(curl -s -o /dev/null -w '%{http_code}' "$SITE$u"); echo "$u $c"
  # 404 só conta como falha no próprio alvo (sistema novo ainda não publicado não trava os outros).
  if [ "$c" != 200 ] && { [ "$c" != 404 ] || [ "$u" = "/$alvo/" ]; }; then falhou=1; fi
done
js=$(curl -s "$SITE/passeios/index.html?v=$TOKEN" | grep -oE '/passeios/assets/index-[A-Za-z0-9_-]+\.js' | head -1)
tipo=$(curl -s -o /dev/null -w '%{content_type}' "$SITE$js"); echo "$js $tipo"
case "$tipo" in *javascript*) ;; *) falhou=1 ;; esac
[ "$alvo" = portal ] || echo "versão no ar: $(curl -s "$SITE/$alvo/VERSAO.txt?v=$TOKEN" | head -1)"
[ $falhou = 0 ] || { echo "ATENÇÃO: algo não respondeu. Para voltar: $0 voltar $alvo"; exit 1; }
echo "OK"
