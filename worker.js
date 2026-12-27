const L = s => s.split(',');
const R = a => a[Math.random() * a.length | 0];
const OFAT = L('Yadro urushi,Pandemiya,Buyuk toshqin,Muzlik davri,Asteroid zarbasi,Vulqon otilishi,Zombi virusi,Sun’iy intellekt isyoni,Qurg‘oqchilik,Quyosh chaqnashi,Kislotali yomg‘ir');
const D = {
  Kasb: L('Shifokor,Muhandis,Fermer,Oshpaz,Elektrik,Kalyanchik,Ashulachi,Bloger,Taksist,Santexnik,Folbin,To‘y boshlovchisi,O‘qituvchi,Harbiy,Novvoy,Tikuvchi,Duradgor,Payvandchi,Veterinar,Hamshira,Stomatolog,Psixolog,Kimyogar,Biolog,Geolog,Agronom,Asalarichi,Cho‘pon,Baliqchi,Ovchi,Quruvchi,Me’mor,Dasturchi,Uchuvchi,Mexanik,Sartarosh,Raqqosa,Aktyor,Rassom,Jurnalist,Advokat,Buxgalter,Bankir,Sotuvchi,Somsapaz,Qassob,O‘t o‘chiruvchi,Kutubxonachi,Sehrgar,Massajchi'),
  Yosh: L('18,21,25,29,34,40,47,55,63,72'),
  'Sog‘liq': L('Mutlaqo sog‘lom,Ko‘zi xira,Astma,Allergiya,Kuchli xurrak,Belida og‘riq,Uyqusizlik,Temir salomatlik,Tez shamollaydi,Zo‘r eshitadi'),
  Hobbi: L('Ko‘kat o‘stirish,Askiya,Radio yasash,Shaxmat,Kurash,Raqs,Toqqa chiqish,Uyda dori tayyorlash,Baliq tutish,Latifa aytish'),
  Fobiya: L('Qorong‘idan qo‘rqadi,Tor joydan qo‘rqadi,Tovuqdan qo‘rqadi,Mikrobdan qo‘rqadi,Fobiyasi yo‘q,Jimlikdan qo‘rqadi,Suvdan qo‘rqadi,Qondan qo‘rqadi,Balandlikdan qo‘rqadi,O‘rgimchakdan qo‘rqadi'),
  Bagaj: L('Urug‘ xaltasi,Dori qutisi,Generator,Dutor,Kalyan,40 ta doshirak,Ishlamaydigan telefon,Bolta,Suv filtri,Qozon,Bir qop guruch,Oltin tish')
};
const KEYS = Object.keys(D);

export class Rooms {
  constructor() { this.waiting = null; }
  async fetch(req) {
    const url = new URL(req.url);
    const n = +url.searchParams.get('n');
    const [client, ws] = Object.values(new WebSocketPair());
    ws.accept();
    this.join(ws, n, (url.searchParams.get('name') || 'O‘yinchi').slice(0, 20));
    return new Response(null, { status: 101, webSocket: client });
  }
  join(ws, n, name) {
    const g = this.waiting || (this.waiting = { n, p: [], phase: 'wait', round: 0, places: n / 2 });
    const me = { id: crypto.randomUUID(), ws, name, in: true, open: [], cards: {} };
    g.p.push(me);
    ws.addEventListener('message', e => { try { this.onMsg(g, me, JSON.parse(e.data)); } catch (err) {} });
    const leave = () => {
      me.ws = null;
      if (g.phase === 'wait') { g.p = g.p.filter(x => x !== me); this.send(g); }
    };
    ws.addEventListener('close', leave);
    ws.addEventListener('error', leave);
    if (g.p.length === n) { this.waiting = null; this.start(g); } else this.send(g);
  }
  emit(p, data) { try { p.ws && p.ws.send(JSON.stringify(data)); } catch (e) {} }
  send(g) {
    g.p.forEach((me, i) => this.emit(me, {
      t: 'state', phase: g.phase, n: g.n, places: g.places, ofat: g.ofat, round: g.round, turn: g.turn, me: i,
      left: g.end ? Math.max(0, Math.round((g.end - Date.now()) / 1000)) : 0,
      cards: me.cards, opened: me.open, voted: me.vote !== undefined, out: g.out,
      players: g.p.map(p => ({ name: p.name, in: p.in, open: p.open.map(k => k + ': ' + p.cards[k]) }))
    }));
  }
  timer(g, sec, next) {
    clearTimeout(g.timer);
    g.end = Date.now() + sec * 1000;
    g.next = next;
    g.timer = setTimeout(next, sec * 1000);
    this.send(g);
  }
  start(g) {
    g.ofat = R(OFAT);
    for (const k of KEYS) {
      const deck = [...D[k]].sort(() => Math.random() - .5);
      g.p.forEach((p, i) => p.cards[k] = deck[i % deck.length]);
    }
    this.round(g);
  }
  round(g) {
    if (!g.p.some(p => p.ws)) return;
    g.round++; g.phase = 'open'; g.turn = null;
    g.p.forEach(p => { p.chosen = false; p.vote = undefined; });
    this.timer(g, 20, () => this.talk(g));
  }
  reveal(g, p, k) {
    if (p.chosen || p.open.includes(k) || !KEYS.includes(k) || (g.round === 1 && k !== 'Kasb')) return;
    p.open.push(k); p.chosen = true;
  }
  talk(g) {
    g.p.filter(p => p.in && !p.chosen).forEach(p => this.reveal(g, p, g.round === 1 ? 'Kasb' : R(KEYS.filter(k => !p.open.includes(k)))));
    g.phase = 'turn';
    const queue = g.p.map((p, i) => i).filter(i => g.p[i].in && g.p[i].ws);
    const step = () => {
      if (!queue.length) { g.phase = 'talk'; g.turn = null; return this.timer(g, 60, () => this.vote(g)); }
      g.turn = queue.shift();
      this.timer(g, 25, step);
    };
    step();
  }
  vote(g) { g.phase = 'vote'; this.timer(g, 30, () => this.count(g)); }
  count(g) {
    const alive = g.p.filter(p => p.in);
    const score = new Map(alive.map(p => [p, Math.random() / 2]));
    alive.forEach(p => { const t = g.p[p.vote]; if (score.has(t)) score.set(t, score.get(t) + 1); });
    const out = [...score].sort((a, b) => b[1] - a[1])[0][0];
    out.in = false; g.out = out.name; g.phase = 'result';
    this.timer(g, 8, () => {
      if (g.p.filter(p => p.in).length > g.places) return this.round(g);
      g.phase = 'end'; g.end = 0;
      g.p.forEach(p => p.open = [...KEYS]);
      this.send(g);
    });
  }
  onMsg(g, me, m) {
    const i = g.p.indexOf(me);
    if (m.t === 'voice') {
      me.voice = true;
      return this.emit(me, { t: 'peers', ids: g.p.filter(p => p !== me && p.voice && p.ws).map(p => p.id) });
    }
    if (m.t === 'rtc') {
      const to = g.p.find(p => p.id === m.to);
      if (to) this.emit(to, { t: 'rtc', from: me.id, sdp: m.sdp });
      return;
    }
    if (m.t === 'card' && g.phase === 'open' && me.in) {
      this.reveal(g, me, m.k);
      this.send(g);
    } else if (m.t === 'chat' && me.in && (g.phase === 'talk' || (g.phase === 'turn' && g.turn === i))) {
      const text = String(m.text).trim().slice(0, 200);
      if (text) g.p.forEach(p => this.emit(p, { t: 'chat', name: me.name, text }));
    } else if (m.t === 'vote' && g.phase === 'vote' && me.in && me.vote === undefined && m.to !== i && g.p[m.to]?.in) {
      me.vote = m.to;
      this.send(g);
      if (g.p.filter(p => p.in && p.ws).every(p => p.vote !== undefined)) { clearTimeout(g.timer); this.count(g); }
    }
  }
}

const HTML = String.raw`<!doctype html><html lang="uz"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Bunker</title><script src="https://telegram.org/js/telegram-web-app.js"></script>
<style>
body{margin:0;padding:14px;background:radial-gradient(circle at 50% 0,#7a2414,#120d0b 60%) #120d0b;min-height:100vh;color:#f6ead2;font:16px/1.4 system-ui}
main{max-width:460px;margin:auto}h1,h2{text-align:center;color:#ffb91f;margin:8px 0}
.c{background:#2a1d17;border:1px solid #5a4030;border-radius:14px;padding:10px 12px;margin:8px 0}.out{opacity:.4}.now{border-color:#ffb91f;border-width:3px}
button,input{width:100%;box-sizing:border-box;padding:13px;margin:5px 0;border-radius:12px;border:0;font:600 16px system-ui}
button{background:linear-gradient(#ffd45a,#f09a00);color:#1d1410}
#log{max-height:220px;overflow:auto}
</style></head><body><main><div id="top"></div><button id="mic" hidden>🎤 Ovozni yoqish</button><div id="log"></div>
<div id="chat" hidden><input id="text" maxlength="200" placeholder="Xabar yozing"><button id="go">Yuborish</button></div>
<div id="list"></div></main><script>
var tg=window.Telegram&&Telegram.WebApp;if(tg){tg.ready();tg.expand()}
var user=tg&&tg.initDataUnsafe.user, ws, S, clock;
function $(id){return document.getElementById(id)}
function el(tag,text,box,cls){var e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;$(box).appendChild(e);return e}
function btn(text,fn,box){el('button',text,box||'top').onclick=fn}
function send(o){ws.send(JSON.stringify(o))}
function home(){stopVoice();$('top').innerHTML='';$('list').innerHTML='';$('log').innerHTML='';$('chat').hidden=true;
el('h1','☢️ BUNKER','top');el('h2','So‘nggi eshik','top');
[6,8,10].forEach(function(n){btn(n+' kishilik xona',function(){join(n)})})}
function join(n){var name=user?user.first_name:'Mehmon'+Math.floor(Math.random()*1000);
ws=new WebSocket(location.origin.replace('http','ws')+'/ws?n='+n+'&name='+encodeURIComponent(name));
$('top').innerHTML='';el('h2','Ulanyapti…','top');
ws.onmessage=function(e){var m=JSON.parse(e.data);
if(m.t==='peers'){m.ids.forEach(call)}else if(m.t==='rtc'){signal(m)}else if(m.t==='chat'){var d=el('div',m.name+': '+m.text,'log','c');d.scrollIntoView({block:'nearest'})}else{S=m;draw()}};
ws.onclose=function(){stopVoice();clearInterval(clock);if(!S||S.phase!=='end'){$('top').innerHTML='';el('h2','Aloqa uzildi','top');btn('Bosh menyu',home)}}}
var mic=null,peers={};
function canTalk(){return !!S&&S.players[S.me].in&&(S.phase==='wait'||S.phase==='talk'||S.phase==='end'||(S.phase==='turn'&&S.turn===S.me))}
function setMic(){if(!mic)return;var on=canTalk();mic.getAudioTracks()[0].enabled=on;$('mic').textContent=on?'🎙 Mikrofon ochiq, gapiring':'🔇 Mikrofon yopiq, tinglang'}
function peer(id){if(peers[id])peers[id].close();var p=peers[id]=new RTCPeerConnection({iceServers:[{urls:'stun:stun.cloudflare.com:3478'}]});
mic.getTracks().forEach(function(t){p.addTrack(t,mic)});
p.ontrack=function(e){var a=p.audio||(p.audio=document.createElement('audio'));a.autoplay=true;a.srcObject=e.streams[0];document.body.appendChild(a);a.play().catch(function(){})};
return p}
function gathered(p){return new Promise(function(ok){if(p.iceGatheringState==='complete')return ok();setTimeout(ok,2000);p.onicegatheringstatechange=function(){if(p.iceGatheringState==='complete')ok()}})}
async function reply(p,id){await p.setLocalDescription();await gathered(p);send({t:'rtc',to:id,sdp:p.localDescription})}
function call(id){reply(peer(id),id)}
async function signal(m){if(!mic)return;var p=m.sdp.type==='offer'?peer(m.from):peers[m.from];if(!p)return;await p.setRemoteDescription(m.sdp);if(m.sdp.type==='offer')reply(p,m.from)}
function stopVoice(){Object.values(peers).forEach(function(p){p.close();if(p.audio)p.audio.remove()});peers={};if(mic)mic.getTracks().forEach(function(t){t.stop()});mic=null;$('mic').hidden=true;$('mic').textContent='🎤 Ovozni yoqish'}
$('mic').onclick=async function(){if(mic)return;try{mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});setMic();send({t:'voice'})}catch(e){$('mic').textContent='Mikrofonga ruxsat berilmadi'}};
function draw(){$('mic').hidden=false;setMic();clearInterval(clock);$('top').innerHTML='';$('list').innerHTML='';
var me=S.players[S.me];
var titles={wait:'O‘yinchilar: '+S.players.length+'/'+S.n,open:'Kartani oching',turn:S.turn===S.me?'Sizning navbatingiz!':'Gapiryapti: '+(S.players[S.turn]||{}).name,talk:'Umumiy muhokama',vote:'Kim chiqsin?',result:S.out+' chiqdi 🚪',end:'O‘yin tugadi'};
if(S.ofat)el('h2','🔥 '+S.ofat+' · joy: '+S.places,'top');
el('h2',titles[S.phase],'top');
if(S.left){var left=S.left,t=el('div','⏱ '+left+' s','top');clock=setInterval(function(){if(left>0)t.textContent='⏱ '+(--left)+' s'},1000)}
if(S.phase!=='wait'){var box=el('div','','top','c');Object.keys(S.cards).forEach(function(k){var d=document.createElement('div');d.textContent=(S.opened.indexOf(k)<0?'🔒 ':'👁 ')+k+': '+S.cards[k];box.appendChild(d)})}
if(S.phase==='open'&&me.in)Object.keys(S.cards).forEach(function(k){if(S.opened.indexOf(k)<0&&(S.round>1||k==='Kasb'))btn(k+' ochish',function(){send({t:'card',k:k})})});
$('chat').hidden=!(me.in&&(S.phase==='talk'||(S.phase==='turn'&&S.turn===S.me)));
S.players.forEach(function(p,i){var d=el('div','','list','c'+(p.in?'':' out')+(S.turn===i?' now':''));
d.textContent=(p.in?'👤 ':'💀 ')+p.name+(p.open.length?' | '+p.open.join(', '):'');
if(S.phase==='vote'&&me.in&&p.in&&i!==S.me&&!S.voted)btn(p.name+' chiqsin',function(){send({t:'vote',to:i})},'list')});
if(S.phase==='end')btn('Yana o‘ynash',function(){ws.onclose=null;ws.close();S=null;home()})}
$('go').onclick=function(){if($('text').value.trim()){send({t:'chat',text:$('text').value});$('text').value=''}};
home();
</script></body></html>`;

export default {
  fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/ws') {
      const n = +url.searchParams.get('n');
      if (![6, 8, 10].includes(n) || req.headers.get('Upgrade') !== 'websocket') return new Response('Xato', { status: 400 });
      return env.ROOMS.get(env.ROOMS.idFromName('r' + n)).fetch(req);
    }
    return new Response(HTML, { headers: { 'content-type': 'text/html; charset=utf-8' } });
  }
};
