const L = s => s.split(',');
const R = a => a[(Math.random() * a.length) | 0];

const OFAT = [
  "Yadroviy qish|harorat keskin tushadi, quyosh ko‘rinmaydi",
  "Zaharli tuman|filtrsiz tashqariga chiqish o‘lim",
  "Zombi epidemiyasi|shovqin va yorug‘lik xavfli",
  "Kuchli zilzila|devor yoriqlari va toshqin xavfi",
  "Quyosh chaqnashi (EMP)|elektronika va aloqa ishdan chiqadi",
  "Supervulqon kuli|ventilyatsiya tez tiqiladi",
  "Suv bosqini|pastki qavatlar suvga to‘ladi",
  "Noma’lum virus|karantin va tez tarqaladigan infeksiya",
  "Sun’iy intellekt isyoni|eshik va dronlar dushmanga aylandi",
  "Kislorod tanqisligi|ortiqcha odam halokatga olib keladi",
  "Qurg‘oqchilik va ocharchilik|suv va ovqat 2 barobar tez kamayadi",
  "Anomaliya|xonalar va jihozlar g‘alati o‘zgaradi"
];

const D = {
  Kasb: ["Jarroh","Epidemiolog","Dala feldsheri","Farmatsevt","Psixolog","Elektrik ustasi","Santexnik","Payvandchi","Duradgor","Ventilyatsiya ustasi","Avtomexanik","Qulfsoz","Soatsoz","Mardikor","Shaxtyor","Yuk tashuvchi","Quduqchi","Buzg‘unchi","Xaker","Muhandis-konstruktor","Radiotexnik","Energetik","Kimyogar","Biolog","Harbiy muhandis","Snayper","Dron operatori","Xavfsizlik boshlig‘i","Oshpaz","Agronom","Veterinar","Logist","Qo‘riqchi","Tikuvchi","Qutqaruvchi","Geolog","Suvchi","Arxivchi","Kalyanchi","Vag‘tutachi","TikToker","Stand-up komik","Astrolog","Barista","Modelyer","DJ","Qimorboz","Musiqachi","Paparatsi","Faylasuf-prokrastinator"],
  Yosh: L('18,21,25,29,34,40,47,55,63,72'),
  'Sog‘liq': L('Mutlaqo sog‘lom,Ko‘zi xira,Astma,Allergiya,Kuchli xurrak,Belida og‘riq,Uyqusizlik,Temir salomatlik,Tez shamollaydi,Zo‘r eshitadi'),
  Hobbi: L('Ko‘kat o‘stirish,Askiya,Radio yasash,Shaxmat,Kurash,Raqs,Toqqa chiqish,Uyda dori tayyorlash,Baliq tutish,Latifa aytish'),
  Fobiya: L('Qorong‘idan qo‘rqadi,Tor joydan qo‘rqadi,Tovuqdan qo‘rqadi,Mikrobdan qo‘rqadi,Fobiyasi yo‘q,Jimlikdan qo‘rqadi,Suvdan qo‘rqadi,Qondan qo‘rqadi,Balandlikdan qo‘rqadi,O‘rgimchakdan qo‘rqadi'),
  Bagaj: L('Urug‘ xaltasi,Dori qutisi,Generator,Dutor,Kalyan,40 ta doshirak,Ishlamaydigan telefon,Bolta,Suv filtri,Qozon,Bir qop guruch,Oltin tish')
};
const KEYS = Object.keys(D);

const EVENTS = [
  'Generator o‘chdi: muhokama qisqaradi|30',
  'Ratsiyadan noma’lum signal keldi. Unga ishonasizmi?|60',
  'Suv quvuri yorildi: kim tuzata oladi?|60',
  'Kalamushlar omborga kirdi: oziq-ovqat kamaydi|60',
  'Eshikni kimdir taqillatyapti...|45',
  'Havo filtri tiqildi: tez qaror qiling|30',
  'Eski ombor topildi: omad kulib boqdi|75',
  'Bunkerda kimdir yo‘talyapti: kim davolaydi?|60',
  'Chiroq miltillayapti: hamma asabiy|45',
  'Devorda yoriq paydo bo‘ldi: kim yopadi?|60'
];

// Mavjud base64 rasmni shu yerga qo'ying (ixtiyoriy)
const HALL_B64 = "";

const STARS_PRICES = {
  reroll: { title: "Karta almashtirish (Reroll)", desc: "Bitta tasodifiy kartangizni yangisiga almashtiradi.", amount: 15 },
  vip_room: { title: "VIP Bunker Xonasi", desc: "Maxsus ofat + 2x tez start + lobbida ustuvorlik.", amount: 35 }
};

export default {
  async fetch(request, env) {
    if (request.method !== "POST") return new Response("BUNKER BOT ONLINE", { status: 200 });

    const update = await request.json();
    const token = env.BOT_TOKEN;

    if (update.pre_checkout_query) {
      await tg(token, "answerPreCheckoutQuery", {
        pre_checkout_query_id: update.pre_checkout_query.id,
        ok: true
      });
      return new Response("OK");
    }

    if (update.message?.successful_payment) {
      const payload = update.message.successful_payment.invoice_payload;
      const userId = update.message.from.id;
      await applyPurchase(env, token, update.message.chat.id, userId, payload);
      return new Response("OK");
    }

    if (update.callback_query) {
      await handleCallback(env, token, update.callback_query);
      return new Response("OK");
    }

    if (update.message) {
      await handleMessage(env, token, update.message);
      return new Response("OK");
    }

    return new Response("OK");
  }
};

function generateCard() {
  const card = {};
  for (const k of KEYS) card[k] = R(D[k]);
  return card;
}

function formatCardHtml(userName, card, revealed = {}) {
  const lines = KEYS.map(k => {
    const icon = revealed[k] ? "🔓" : "🔒";
    return `${icon} <b>${k}:</b> <code>${card[k]}</code>`;
  });
  return `🪪 <b>${esc(userName)} — Dosye</b>\n` + lines.join("\n");
}

function esc(s = "") {
  return String(s).replace(/[&<>"']/g, m => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[m]));
}

async function getGame(env, chatId) {
  const raw = await env.GAME_KV.get(`game:${chatId}`);
  return raw ? JSON.parse(raw) : null;
}

async function saveGame(env, chatId, game) {
  await env.GAME_KV.put(`game:${chatId}`, JSON.stringify(game), { expirationTtl: 86400 });
}

async function getWallet(env, userId) {
  const raw = await env.GAME_KV.get(`wallet:${userId}`);
  return raw ? JSON.parse(raw) : { rerolls: 0, vip: false };
}

async function saveWallet(env, userId, wallet) {
  await env.GAME_KV.put(`wallet:${userId}`, JSON.stringify(wallet));
}

async function applyPurchase(env, token, chatId, userId, payload) {
  const wallet = await getWallet(env, userId);
  if (payload === "reroll") {
    wallet.rerolls += 1;
    await saveWallet(env, userId, wallet);
    await sendMsg(token, chatId, "✅ <b>Reroll kartasi qo‘shildi!</b> Endi o‘yin paytida 1 ta xarakteristikani almashtira olasiz.");
  } else if (payload === "vip_room") {
    wallet.vip = true;
    await saveWallet(env, userId, wallet);
    await sendMsg(token, chatId, "👑 <b>VIP Bunker statusi faollashdi!</b> Yangi xona ochishda maxsus imkoniyatlar mavjud.");
  }
}

async function handleMessage(env, token, msg) {
  const chatId = msg.chat.id;
  const text = (msg.text || "").trim();
  const from = msg.from;

  if (text.startsWith("/start") || text.startsWith("/menu")) {
    await sendMsg(token, chatId,
      `☢️ <b>BUNKER — Omon Qolish O‘yini</b>\n\n` +
      `Falokat boshlandi. Bunkerga faqat <b>yarim o‘yinchilar</b> kiradi — qolganlarini ovoz berib chiqarib yuboring.\n\n` +
      `• /newgame — Yangi bunker xonasi ochish\n` +
      `• /shop — Stars do‘koni (Reroll, VIP)\n` +
      `• /mycard — Shaxsiy kartangizni ko‘rish`,
      {
        inline_keyboard: [
          [{ text: "☢️ Yangi Bunker Ochish", callback_data: "newgame" }],
          [{ text: "⭐ Stars Do‘koni", callback_data: "shop" }, { text: "📜 Qoidalar", callback_data: "rules" }]
        ]
      }
    );
    return;
  }

  if (text.startsWith("/newgame")) {
    await startLobby(env, token, chatId, from);
    return;
  }

  if (text.startsWith("/shop")) {
    await sendShop(token, chatId);
    return;
  }

  if (text.startsWith("/mycard")) {
    const game = await getGame(env, chatId);
    const p = game?.players?.[from.id];
    if (!p) {
      await sendMsg(token, chatId, "Siz bu xonada o‘ynamayapsiz.");
      return;
    }
    await sendMsg(token, from.id, formatCardHtml(from.first_name, p.card, p.revealed));
  }
}

async function startLobby(env, token, chatId, host) {
  const wallet = await getWallet(env, host.id);
  const rawDisaster = R(OFAT);
  const [disasterName, disasterDesc] = rawDisaster.split("|");
  const seats = wallet.vip ? 3 : 2;

  const game = {
    chatId,
    hostId: host.id,
    vip: wallet.vip,
    phase: "lobby",
    disaster: { name: disasterName, desc: disasterDesc },
    seats,
    round: 1,
    players: {
      [host.id]: {
        id: host.id,
        name: host.first_name || "O‘yinchi",
        card: generateCard(),
        revealed: {},
        alive: true,
        votes: 0
      }
    },
    votedBy: {}
  };
  await saveGame(env, chatId, game);

  if (HALL_B64) {
    await sendPhotoBase64(token, chatId, HALL_B64, `🏢 Bunker kirish zali${wallet.vip ? " (VIP)" : ""}`);
  }

  await sendMsg(token, chatId,
    `🚨 <b>BUNKER LOBBISI OCHILDI</b> ${wallet.vip ? "👑 <i>VIP</i>" : ""}\n` +
    `🌋 <b>Ofat:</b> ${esc(disasterName)}\n` +
    `⚠️ <i>${esc(disasterDesc)}</i>\n` +
    `🪑 <b>Bunker joylari:</b> ${seats} kishi\n\n` +
    `👥 <b>Ro‘yxat (1):</b> ${esc(host.first_name)}`,
    lobbyKeyboard()
  );
}

function lobbyKeyboard() {
  return {
    inline_keyboard: [
      [{ text: "➕ Qo‘shilish", callback_data: "join" }, { text: "▶️ O‘yinni Boshlash", callback_data: "start" }],
      [{ text: "⭐ VIP / Reroll", callback_data: "shop" }]
    ]
  };
}

async function handleCallback(env, token, cq) {
  const chatId = cq.message.chat.id;
  const msgId = cq.message.message_id;
  const user = cq.from;
  const data = cq.data;

  await tg(token, "answerCallbackQuery", { callback_query_id: cq.id });

  if (data === "rules") {
    await sendMsg(token, chatId,
      `📜 <b>Qoidalar:</b>\n1. Har raundda 1 ta kartangizni ochasiz.\n2. Muhokama qiling — kim foydasiz?\n3. Ovoz berishda eng ko‘p ovoz olgan chiqib ketadi.\n4. Oxirida faqat bunker o‘rinlariga sig‘adiganlar omon qoladi.`
    );
    return;
  }

  if (data === "shop") {
    await sendShop(token, chatId);
    return;
  }

  if (data.startsWith("buy:")) {
    const sku = data.split(":")[1];
    const item = STARS_PRICES[sku];
    if (!item) return;
    await tg(token, "sendInvoice", {
      chat_id: chatId,
      title: item.title,
      description: item.desc,
      payload: sku,
      currency: "XTR",
      prices: [{ label: item.title, amount: item.amount }]
    });
    return;
  }

  if (data === "newgame") {
    await startLobby(env, token, chatId, user);
    return;
  }

  const game = await getGame(env, chatId);
  if (!game) return;

  if (data === "join" && game.phase === "lobby") {
    if (!game.players[user.id]) {
      game.players[user.id] = {
        id: user.id,
        name: user.first_name || "O‘yinchi",
        card: generateCard(),
        revealed: {},
        alive: true,
        votes: 0
      };
      await saveGame(env, chatId, game);
    }
    const list = Object.values(game.players).map((p, i) => `${i + 1}. ${esc(p.name)}`).join("\n");
    await editMsg(token, chatId, msgId,
      `🚨 <b>BUNKER LOBBISI</b>\n🌋 <b>Ofat:</b> ${esc(game.disaster.name)}\n🪑 <b>Joylar:</b> ${game.seats}\n\n👥 <b>O‘yinchilar:</b>\n${list}`,
      lobbyKeyboard()
    );
    return;
  }

  if (data === "start" && game.phase === "lobby") {
    const alive = Object.values(game.players);
    if (alive.length < 3) {
      await sendMsg(token, chatId, "⚠️ Kamida <b>3 ta o‘yinchi</b> kerak.");
      return;
    }
    game.phase = "playing";
    game.seats = Math.max(1, Math.floor(alive.length / 2));
    await saveGame(env, chatId, game);

    for (const p of alive) {
      await sendMsg(token, p.id, formatCardHtml(p.name, p.card, p.revealed), revealKeyboard(p.id));
    }

    const evRaw = R(EVENTS);
    const [evText, evSec] = evRaw.split("|");
    await sendMsg(token, chatId,
      `🔥 <b>O‘YIN BOSHLANDI! (Raund ${game.round})</b>\n` +
      `🌋 <b>Ofat:</b> ${esc(game.disaster.name)}\n` +
      `⚡ <b>Hodisa (${evSec}s):</b> ${esc(evText)}\n\n` +
      `Har kim shaxsiy chatdan bitta kartani ochsin, keyin ovoz bering.`,
      roundKeyboard(game)
    );
    return;
  }

  if (data.startsWith("rev:")) {
    const [, pid, key] = data.split(":");
    if (Number(pid) !== user.id) return;
    const p = game.players[user.id];
    if (!p || !p.alive) return;
    p.revealed[key] = true;
    await saveGame(env, chatId, game);
    await sendMsg(token, user.id, `🔓 <b>${key}</b> ochildi: <code>${p.card[key]}</code>`);
    await sendMsg(token, chatId, `📢 <b>${esc(p.name)}</b> o‘zining <b>${key}</b> kartasini ochdi: <code>${p.card[key]}</code>`);
    return;
  }

  if (data.startsWith("vote:")) {
    const targetId = data.split(":")[1];
    if (game.votedBy[user.id]) return;
    const voter = game.players[user.id];
    const target = game.players[targetId];
    if (!voter?.alive || !target?.alive) return;

    game.votedBy[user.id] = targetId;
    target.votes += 1;

    const alive = Object.values(game.players).filter(p => p.alive);
    if (Object.keys(game.votedBy).length >= alive.length) {
      alive.sort((a, b) => b.votes - a.votes);
      const evicted = alive[0];
      evicted.alive = false;
      await sendMsg(token, chatId, `🗳 <b>${esc(evicted.name)}</b> eng ko‘p ovoz (${evicted.votes}) bilan bunkerdan chiqarildi.`);

      for (const p of Object.values(game.players)) {
        p.votes = 0;
      }
      game.votedBy = {};
      game.round += 1;

      const remaining = Object.values(game.players).filter(p => p.alive);
      if (remaining.length <= game.seats) {
        game.phase = "ended";
        const winners = remaining.map(p => `✅ ${esc(p.name)} (${p.card.Kasb})`).join("\n");
        await sendMsg(token, chatId,
          `🏆 <b>YAKUNIY NATIJA</b>\n🌋 Ofat: <b>${esc(game.disaster.name)}</b>\n\nBunkerda qolganlar:\n${winners}`,
          { inline_keyboard: [[{ text: "🔁 Yana O‘ynash", callback_data: "newgame" }]] }
        );
      } else {
        await sendMsg(token, chatId, `➡️ <b>Raund ${game.round}</b> boshlandi. Ovoz bering:`, roundKeyboard(game));
      }
    }
    await saveGame(env, chatId, game);
  }
}

function revealKeyboard(pid) {
  return {
    inline_keyboard: KEYS.map(k => [{ text: `🔓 ${k}`, callback_data: `rev:${pid}:${k}` }])
  };
}

function roundKeyboard(game) {
  const alive = Object.values(game.players).filter(p => p.alive);
  return {
    inline_keyboard: alive.map(p => [{ text: `🗳 ${p.name}ga ovoz`, callback_data: `vote:${p.id}` }])
  };
}

async function sendShop(token, chatId) {
  await sendMsg(token, chatId,
    `⭐ <b>BUNKER STARS DO‘KONI</b>\n\n` +
    `• <b>Reroll</b> — 15 ⭐ (kartani almashtirish)\n` +
    `• <b>VIP Bunker</b> — 35 ⭐ (qo‘shimcha o‘rin + belgi)`,
    {
      inline_keyboard: [
        [{ text: "🔄 Reroll (15 ⭐)", callback_data: "buy:reroll" }],
        [{ text: "👑 VIP Bunker (35 ⭐)", callback_data: "buy:vip_room" }]
      ]
    }
  );
}

async function tg(token, method, body) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  return res.json();
}

async function sendMsg(token, chatId, text, reply_markup = null) {
  return tg(token, "sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    ...(reply_markup ? { reply_markup } : {})
  });
}

async function editMsg(token, chatId, message_id, text, reply_markup = null) {
  return tg(token, "editMessageText", {
    chat_id: chatId,
    message_id,
    text,
    parse_mode: "HTML",
    ...(reply_markup ? { reply_markup } : {})
  });
}

async function sendPhotoBase64(token, chatId, b64, caption) {
  const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const form = new FormData();
  form.append("chat_id", String(chatId));
  form.append("caption", caption);
  form.append("photo", new Blob([bin], { type: "image/jpeg" }), "hall.jpg");
  await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, { method: "POST", body: form });
}