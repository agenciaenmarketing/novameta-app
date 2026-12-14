/* ================= IMPRESSORA TÉRMICA BLUETOOTH (ESC/POS) ================= */
// As térmicas baratas de 58 mm não imprimem a página do navegador nem PDF: precisam de comandos ESC/POS.
// Duas saídas: Web Bluetooth (Chrome no Android, Windows e Mac; só impressoras BLE; só em https)
// e o app RawBT no Android (qualquer impressora Bluetooth pareada). O texto vai sem acento:
// cada impressora usa uma tabela de caracteres e troca "ç/ã" por símbolos.
const IMPRESSORA_KEY='nm-uniformes-impressora'; // navegador | bluetooth | rawbt
const COLUNAS_58=32;
const SERVICOS_BT=[
  '000018f0-0000-1000-8000-00805f9b34fb', // genéricas (MTP, PT-210, GOOJPRT…)
  '0000ff00-0000-1000-8000-00805f9b34fb', '0000ffe0-0000-1000-8000-00805f9b34fb',
  '0000ae30-0000-1000-8000-00805f9b34fb', '0000fee7-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455', // módulos Microchip/ISSC
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
];
const temWebBluetooth = () => !!navigator.bluetooth;
const ehAndroid = () => /Android/i.test(navigator.userAgent);
const impressoraDoAparelho = () => lsGet(IMPRESSORA_KEY) || (ehAndroid() ? 'rawbt' : 'navegador'); // no Android, padrão é o RawBT (a impressão do navegador não sai na térmica)

const asciiCupom = s => String(s??'').replace(/[  ]/g,' ').replace(/º/g,'o').replace(/ª/g,'a').normalize('NFD').replace(/[̀-ͯ]/g,'')
  .replace(/[–—]/g,'-').replace(/[“”]/g,'"').replace(/[‘’]/g,"'").replace(/·/g,'-').replace(/…/g,'...').replace(/[^\x20-\x7E]/g,'');
function quebrarCupom(t, n){
  const out=[];
  for (const par of asciiCupom(t).split('\n')){
    let atual='';
    for (const p of par.split(' ')){
      if (!atual) atual=p; else if ((atual+' '+p).length<=n) atual+=' '+p; else { out.push(atual); atual=p; }
      while (atual.length>n){ out.push(atual.slice(0,n)); atual=atual.slice(n); }
    }
    out.push(atual);
  }
  return out;
}
/** Linhas de texto do cupom (as mesmas do cupom em tela/PDF) já no tamanho da bobina. */
function textoCupom(v, n=COLUNAS_58){
  const out=[];
  for (const l of linhasCupom(v)){
    if (l.hr){ out.push({t:'-'.repeat(n)}); continue; }
    if (l.l!==undefined){ const r=asciiCupom(l.r), e=asciiCupom(l.l).slice(0,Math.max(0,n-r.length-1)); out.push({t:e.padEnd(n-r.length)+r, b:l.b}); continue; }
    for (const t of quebrarCupom(l.t,n)) out.push({t, b:l.b, c:l.c});
  }
  return out;
}
function bytesCupom(v){
  const out=[]; const cmd=(...b)=>out.push(...b);
  cmd(0x1b,0x40); cmd(0x1b,0x74,0x00); // inicializa; tabela PC437 (só ASCII é usado)
  for (const l of textoCupom(v)){
    cmd(0x1b,0x61,l.c?1:0); cmd(0x1b,0x45,l.b?1:0);
    for (const ch of l.t) out.push(ch.charCodeAt(0)&0x7f);
    cmd(0x0a);
  }
  cmd(0x1b,0x61,0,0x1b,0x45,0);
  cmd(0x1b,0x64,4);            // avança para destacar
  cmd(0x1d,0x56,0x42,0x00);    // corte (ignorado por quem não tem guilhotina)
  return new Uint8Array(out);
}

let _caracteristicaBT=null;
async function conectarBT(){
  if (_caracteristicaBT?.service?.device?.gatt?.connected) return _caracteristicaBT;
  const device=await navigator.bluetooth.requestDevice({acceptAllDevices:true, optionalServices:SERVICOS_BT});
  const gatt=await device.gatt.connect();
  for (const s of await gatt.getPrimaryServices()) for (const c of await s.getCharacteristics()){
    if (c.properties.write || c.properties.writeWithoutResponse){ _caracteristicaBT=c; return c; }
  }
  throw new Error('A impressora conectou, mas não aceitou o envio. Ela pode ser só Bluetooth clássico: use a opção RawBT.');
}
async function enviarBT(dados){
  const c=await conectarBT();
  for (let i=0;i<dados.length;i+=100){ // BLE aceita poucos bytes por vez
    const parte=dados.slice(i,i+100);
    if (c.properties.writeWithoutResponse) await c.writeValueWithoutResponse(parte); else await c.writeValue(parte);
    await sleep(20);
  }
}
function urlRawBT(dados){ let bin=''; dados.forEach(b=>bin+=String.fromCharCode(b)); const b64=btoa(bin);
  // Chrome no Android só abre o app pelo formato intent: (o link rawbt: puro é ignorado em silêncio).
  return ehAndroid() ? 'intent:base64,'+b64+'#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end;' : 'rawbt:base64,'+b64; }
function enviarRawBT(dados){ window.location.href=urlRawBT(dados); }
const TESTE_RAWBT=()=>[...new TextEncoder().encode('\x1b@\x1ba\x01\x1bE\x01TESTE RAWBT OK\n\x1bE\x00Colegio Nova Meta\n\n\n\n')];

/** Imprime pelo jeito escolhido neste aparelho. Devolve false para cair na impressão do navegador. */
async function imprimirTermica(v){
  const modo=impressoraDoAparelho();
  if (modo==='rawbt'){ enviarRawBT(bytesCupom(v)); toast('Cupom enviado ao app RawBT'); return true; }
  if (modo!=='bluetooth') return false;
  if (!temWebBluetooth()){ toast('Este navegador não imprime por Bluetooth. Use o Google Chrome no Android ou no computador, ou escolha RawBT em Cadastros → Configurações.','erro'); return true; }
  try{ await enviarBT(bytesCupom(v)); toast('Cupom enviado para a impressora'); }
  catch(e){
    _caracteristicaBT=null;
    if (e?.name==='NotFoundError') return true; // a pessoa fechou a lista de aparelhos
    toast(e?.message?.includes('RawBT') ? e.message : 'Não consegui falar com a impressora. Confira se ela está ligada e perto; no Android, tente a opção RawBT.','erro');
  }
  return true;
}

/** Escolha da impressora deste aparelho (fica no navegador, cada computador/celular tem a sua). */
function EscolhaImpressora(){
  const [m,setM]=useState(impressoraDoAparelho());
  const mudar=x=>{ setM(x); lsSet(IMPRESSORA_KEY,x); };
  const op=(k,t,d,off)=>html`<label class="check" style="align-items:flex-start;opacity:${off?.5:1}"><input type="radio" name="impressora" checked=${m===k} disabled=${off} onChange=${()=>mudar(k)}/><span><b>${t}</b><br/><span class="small ink2">${d}</span></span></label>`;
  return html`<div class="stack gap8"><b>Impressora deste aparelho</b>
    ${op('navegador','Impressão do navegador','Impressora comum, maquininha com impressora ou térmica instalada no computador.')}
    ${op('bluetooth','Térmica Bluetooth direto (58 mm)',temWebBluetooth()?'Google Chrome no Android ou computador. Na primeira impressão, escolha a impressora na lista.':'Este navegador não tem Bluetooth: use o Chrome no Android ou no computador.',!temWebBluetooth())}
    ${op('rawbt','Térmica Bluetooth pelo app RawBT (Android)','Para impressoras que não aparecem na opção direta. Instale o RawBT na Play Store e escolha a impressora nele uma vez.',!ehAndroid() && m!=='rawbt')}
    ${m==='rawbt' && html`<div class="stack gap8"><a class="btn" href=${urlRawBT(TESTE_RAWBT())}>Testar RawBT agora</a><span class="tiny muted">Se este botão não abrir o RawBT, o app não está instalado ou o Chrome bloqueou. Se abrir e não imprimir, confira no RawBT: conexão Bluetooth, impressora TB-1025 e driver ESC/POS.</span></div>`}
  </div>`;
}

/* Tema claro/escuro: mesma escolha dos Passeios (chave novameta-tema), vale para os dois sistemas. */
function temaEscuroAtivo(){ const t=document.documentElement.dataset.theme; return t? t==='dark' : matchMedia('(prefers-color-scheme: dark)').matches; }
try{ const t=localStorage.getItem('novameta-tema'); if (t==='escuro') document.documentElement.dataset.theme='dark'; else if (t==='claro') document.documentElement.dataset.theme='light'; }catch{}
function BotaoTema(){
  const [esc,setEsc]=useState(temaEscuroAtivo());
  const trocar=()=>{ const n=!esc; document.documentElement.dataset.theme=n?'dark':'light'; try{ localStorage.setItem('novameta-tema',n?'escuro':'claro'); }catch{} setEsc(n); };
  return html`<button class="swap" onClick=${trocar}>${I(esc?'sol':'lua','ic sm')} ${esc?'Tema claro':'Tema escuro'}</button>`;
}
