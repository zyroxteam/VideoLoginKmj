// KMJ LOGIN REMOTE CONTROL BOT v7 - Full English
// ONLINE KEY ONLY - no offline password. Keys are generated for a Device ID.
// Voice welcome + app lock + force update. Everything controlled from Telegram.
// Token only, no database. Env: BOT_TOKEN, OWNER_ID
// Config + keys are stored in a pinned JSON document in the owner-bot chat.
// App config:  https://YOUR-APP.vercel.app/api/bot?config=1
// Key check:   https://YOUR-APP.vercel.app/api/bot?verify=KEY&device=ID
// Setup once:  https://YOUR-APP.vercel.app/api/bot?setup=1  (after /start)

const TOKEN = process.env.BOT_TOKEN;
const OWNER = String(process.env.OWNER_ID || "");
const API = `https://api.telegram.org/bot${TOKEN}`;

const DEFAULTS = {
  video_url: "https://www.image2url.com/r2/default/videos/1798515815387-15e93261-10d9-4ff8-86e2-f09b281e5390.mp4",
  logo_url: "https://i.ibb.co/9mLPr6fh/1792885282299.png",
  announcement: "",
  welcome_text: "🔥 Welcome to KMJ TIPS 🔥",
  voice_enabled: true,
  voice_text: "Welcome to K M J Tips",
  login_enabled: true,
  locked: false,
  lock_text: "This app is locked by the owner.",
  maintenance: false,
  maintenance_text: "App is under maintenance. Please try again later.",
  force_update: false,
  update_url: "",
  update_text: "A new version is available. Please update the app.",
  latest_version: 0,
  channel_url: "https://t.me/Kmjtrick",
  keys: {}, // { "KMJ-XXXX-XXXX": { expiry, device, banned, created } }
  _awaiting: "",
  _temp_device: ""
};

let cache = { at: 0, config: null, pinnedId: null };

async function tg(method, body) {
  const r = await fetch(`${API}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body || {})
  });
  return r.json();
}

async function loadConfig(force) {
  if (!force && cache.config && Date.now() - cache.at < 10000) return cache.config;
  let config = { ...DEFAULTS };
  try {
    const chat = await tg("getChat", { chat_id: OWNER });
    const pinned = chat && chat.result && chat.result.pinned_message;
    if (pinned && pinned.document) {
      cache.pinnedId = pinned.message_id;
      const f = await tg("getFile", { file_id: pinned.document.file_id });
      const path = f && f.result && f.result.file_path;
      if (path) {
        const r = await fetch(`https://api.telegram.org/file/bot${TOKEN}/${path}`);
        const saved = await r.json();
        config = { ...DEFAULTS, ...saved };
      }
    }
  } catch (e) { /* defaults keep the app working */ }
  cache = { at: Date.now(), config, pinnedId: cache.pinnedId };
  return config;
}

async function saveConfig(config) {
  const text = JSON.stringify(config, null, 2);
  if (cache.pinnedId) {
    try {
      const form = new FormData();
      form.append("chat_id", OWNER);
      form.append("message_id", String(cache.pinnedId));
      form.append("media", JSON.stringify({ type: "document", media: "attach://file" }));
      form.append("file", new Blob([text], { type: "application/json" }), "kmj_login_config.json");
      const r = await fetch(`${API}/editMessageMedia`, { method: "POST", body: form });
      const j = await r.json();
      if (j.ok) { cache = { at: Date.now(), config, pinnedId: cache.pinnedId }; return true; }
    } catch (e) { /* fall through */ }
  }
  const form = new FormData();
  form.append("chat_id", OWNER);
  form.append("caption", "📌 KMJ LOGIN CONFIG - DO NOT DELETE OR UNPIN THIS FILE");
  form.append("document", new Blob([text], { type: "application/json" }), "kmj_login_config.json");
  const r = await fetch(`${API}/sendDocument`, { method: "POST", body: form });
  const j = await r.json();
  if (j.ok) {
    const oldId = cache.pinnedId;
    cache.pinnedId = j.result.message_id;
    await tg("pinChatMessage", { chat_id: OWNER, message_id: cache.pinnedId, disable_notification: true });
    if (oldId && oldId !== cache.pinnedId) {
      await tg("deleteMessage", { chat_id: OWNER, message_id: oldId }).catch(() => {});
    }
    cache = { at: Date.now(), config, pinnedId: cache.pinnedId };
    return true;
  }
  return false;
}

function publicConfig(config) {
  const pub = { ...config };
  delete pub._awaiting;
  delete pub._temp_device;
  delete pub.password;   // old offline password system removed
  delete pub.auth_mode;
  delete pub.keys; // keys never leave the server
  return pub;
}

function makeKey() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const part = () => Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
  return `KMJ-${part()}-${part()}`;
}

function menu(c) {
  const on = (v) => (v ? "ON" : "OFF");
  return {
    inline_keyboard: [
      [{ text: "➕ Generate Key (Device ID)", callback_data: "genkey" },
       { text: "📋 List Keys", callback_data: "listkeys" }],
      [{ text: "🚫 Ban / Unban Key", callback_data: "set:_ban" },
       { text: "🗑 Delete Key", callback_data: "set:_del" }],
      [{ text: "📱 Reset Key Device", callback_data: "set:_reset" },
       { text: "🎬 Change Video URL", callback_data: "set:video_url" }],
      [{ text: "🖼 Change Logo URL", callback_data: "set:logo_url" },
       { text: "📢 Announcement", callback_data: "set:announcement" }],
      [{ text: "👋 Welcome Toast", callback_data: "set:welcome_text" },
       { text: "🎙 Voice Message", callback_data: "set:voice_text" }],
      [{ text: `🔊 Voice Welcome: ${on(c.voice_enabled)}`, callback_data: "toggle:voice_enabled" },
       { text: `🔐 Login: ${on(c.login_enabled)}`, callback_data: "toggle:login_enabled" }],
      [{ text: `🔒 App Lock: ${on(c.locked)}`, callback_data: "toggle:locked" },
       { text: "✏️ Lock Text", callback_data: "set:lock_text" }],
      [{ text: `🛠 Maintenance: ${on(c.maintenance)}`, callback_data: "toggle:maintenance" },
       { text: "✏️ Maintenance Text", callback_data: "set:maintenance_text" }],
      [{ text: `🔄 Force Update: ${on(c.force_update)}`, callback_data: "toggle:force_update" },
       { text: "🔗 Update URL", callback_data: "set:update_url" }],
      [{ text: "✏️ Update Text", callback_data: "set:update_text" },
       { text: `🔢 Latest Version: ${c.latest_version}`, callback_data: "set:latest_version" }],
      [{ text: "📢 Channel URL (Get Access)", callback_data: "set:channel_url" },
       { text: "📊 Show Full Config", callback_data: "show" }]
    ]
  };
}

const PROMPTS = {
  video_url: "🎬 Send the new direct MP4 video URL (https://...mp4):",
  logo_url: "🖼 Send the new logo image URL (https://...png):",
  announcement: "📢 Send the announcement text (send 'off' to disable):",
  welcome_text: "👋 Send the welcome toast text:",
  voice_text: "🎙 Send the voice welcome message (spoken in English):",
  lock_text: "🔒 Send the app lock screen text:",
  maintenance_text: "🛠 Send the maintenance screen text:",
  update_url: "🔗 Send the update download URL:",
  channel_url: "📢 Send your Telegram channel link (example: https://t.me/Kmjtrick):",
  update_text: "🔄 Send the force update message text:",
  latest_version: "🔢 Send the latest versionCode number (example: 5):",
  _genkey: "➕ Send the user's Device ID (shown on the login page, example: KMJ-AB12-CD34):",
  _genkey_days: "📅 How many days should this key work? Send a number (example: 30):",
  _ban: "🚫 Send the key to ban / unban (example: KMJ-ABCD-1234):",
  _del: "🗑 Send the key to delete permanently:",
  _reset: "📱 Send the key whose device should be reset:"
};

async function sendMenu(chatId, config, note) {
  await tg("sendMessage", {
    chat_id: chatId,
    text: (note ? note + "\n\n" : "") +
      "😈 <b>KMJ LOGIN REMOTE CONTROL v7</b>\n" +
      "Everything you change here updates in the app instantly.\n\n" +
      `🔑 Online Key System: <b>ACTIVE</b> (no offline password)\n` +
      `🔑 Keys: ${Object.keys(config.keys || {}).length} | 🔒 Lock: ${config.locked ? "ON" : "OFF"} | ` +
      `🔄 Force Update: ${config.force_update ? "ON" : "OFF"} (v${config.latest_version})`,
    parse_mode: "HTML",
    reply_markup: menu(config)
  });
}

async function verifyKey(key, device) {
  const config = await loadConfig(true);
  const rec = (config.keys || {})[key];
  if (!rec) return { ok: false, reason: "invalid" };
  if (rec.banned) return { ok: false, reason: "banned" };
  if (rec.expiry && Date.now() > rec.expiry) return { ok: false, reason: "expired" };
  if (rec.device && device && rec.device !== device) return { ok: false, reason: "device" };
  if (!rec.device && device) {
    rec.device = device; // bind on first use
    await saveConfig(config);
  }
  return { ok: true, expiry: rec.expiry || 0 };
}

async function handleUpdate(update) {
  const msg = update.message;
  const cb = update.callback_query;

  if (cb) {
    if (String(cb.from.id) !== OWNER) {
      await tg("answerCallbackQuery", { callback_query_id: cb.id, text: "Owner only" });
      return;
    }
    const config = await loadConfig(true);
    const data = cb.data || "";
    await tg("answerCallbackQuery", { callback_query_id: cb.id });

    if (data === "genkey") {
      config._awaiting = "_genkey";
      await saveConfig(config);
      await tg("sendMessage", { chat_id: OWNER, text: PROMPTS._genkey });
    } else if (data === "listkeys") {
      const keys = Object.entries(config.keys || {});
      const text = keys.length === 0 ? "🔑 No keys yet. Tap Generate Key." :
        "🔑 <b>All Keys</b>\n" + keys.map(([k, r]) =>
          `<code>${k}</code> | ${r.banned ? "🚫 BANNED" : "✅ Active"} | ` +
          `Expires: ${r.expiry ? new Date(r.expiry).toISOString().slice(0, 10) : "Never"} | ` +
          `Device: ${r.device || "Not set"}`).join("\n");
      await tg("sendMessage", { chat_id: OWNER, text, parse_mode: "HTML", reply_markup: menu(config) });
    } else if (data.startsWith("set:")) {
      config._awaiting = data.slice(4);
      await saveConfig(config);
      await tg("sendMessage", { chat_id: OWNER, text: PROMPTS[config._awaiting] || "Send the value:" });
    } else if (data.startsWith("toggle:")) {
      const key = data.slice(7);
      config[key] = !config[key];
      await saveConfig(config);
      await sendMenu(OWNER, config, `✅ ${key} is now ${config[key] ? "ON" : "OFF"}.`);
    } else if (data === "show") {
      await tg("sendMessage", {
        chat_id: OWNER,
        text: "📊 <b>Current Config</b>\n<pre>" + JSON.stringify(publicConfig(config), null, 2) + "</pre>",
        parse_mode: "HTML",
        reply_markup: menu(config)
      });
    }
    return;
  }

  if (!msg || !msg.text) return;
  if (String(msg.from.id) !== OWNER) {
    await tg("sendMessage", { chat_id: msg.chat.id, text: "🔥 KMJ TIPS Login Remote Bot. Owner-only control." });
    return;
  }

  const config = await loadConfig(true);
  const text = msg.text.trim();

  if (text === "/start" || text === "/menu") {
    if (!cache.pinnedId) await saveConfig(config);
    await sendMenu(OWNER, config, "👋 Welcome, boss!");
    return;
  }

  if (config._awaiting) {
    const field = config._awaiting;
    config._awaiting = "";

    if (field === "_genkey") {
      const deviceId = text.toUpperCase().trim();
      if (!/^KMJ-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(deviceId)) {
        config._awaiting = "_genkey";
        await saveConfig(config);
        await tg("sendMessage", { chat_id: OWNER, text: "❌ Wrong Device ID format. It looks like KMJ-AB12-CD34 (shown on the user's login page). Send it again:" });
        return;
      }
      config._temp_device = deviceId;
      config._awaiting = "_genkey_days";
      await saveConfig(config);
      await tg("sendMessage", { chat_id: OWNER, text: `📱 Device ID: <code>${deviceId}</code>\n` + PROMPTS._genkey_days, parse_mode: "HTML" });
      return;
    }
    if (field === "_genkey_days") {
      const days = parseInt(text, 10);
      if (!days || days <= 0) {
        config._awaiting = "_genkey_days";
        await saveConfig(config);
        await tg("sendMessage", { chat_id: OWNER, text: "❌ Send a valid number of days, example: 30" });
        return;
      }
      let key = makeKey();
      while (config.keys[key]) key = makeKey();
      config.keys[key] = {
        expiry: Date.now() + days * 86400000,
        device: config._temp_device || "",
        banned: false,
        created: Date.now()
      };
      const deviceId = config._temp_device;
      config._temp_device = "";
      await saveConfig(config);
      await sendMenu(OWNER, config,
        `✅ Key created for Device ID <code>${deviceId}</code> (${days} days):\n<code>${key}</code>\n` +
        "This key works ONLY on that device. Fake keys never work.");
      return;
    }
    if (field === "_ban" || field === "_del" || field === "_reset") {
      const key = text.toUpperCase();
      if (!config.keys[key]) {
        await saveConfig(config);
        await sendMenu(OWNER, config, `❌ Key not found: <code>${key}</code>`);
        return;
      }
      if (field === "_ban") config.keys[key].banned = !config.keys[key].banned;
      if (field === "_del") delete config.keys[key];
      if (field === "_reset") config.keys[key].device = "";
      await saveConfig(config);
      await sendMenu(OWNER, config, `✅ Done for key <code>${key}</code>.`);
      return;
    }
    if ((field === "video_url" || field === "logo_url" || field === "update_url" || field === "channel_url") && !/^https?:\/\//i.test(text)) {
      config._awaiting = field;
      await saveConfig(config);
      await tg("sendMessage", { chat_id: OWNER, text: "❌ That is not a valid URL. Send a link starting with https://" });
      return;
    }
    if (field === "latest_version") {
      const v = parseInt(text, 10);
      if (isNaN(v) || v < 0) {
        config._awaiting = field;
        await saveConfig(config);
        await tg("sendMessage", { chat_id: OWNER, text: "❌ Send a number, example: 5" });
        return;
      }
      config.latest_version = v;
    } else {
      config[field] = (field === "announcement" && text.toLowerCase() === "off") ? "" : text;
    }
    const ok = await saveConfig(config);
    await sendMenu(OWNER, config, ok
      ? `✅ <b>${field}</b> updated! The app will use the new value on next open.`
      : "❌ Save failed. Did you delete the pinned config file?");
    return;
  }

  await sendMenu(OWNER, config);
}

module.exports = async (req, res) => {
  try {
    const url = new URL(req.url, "https://x");
    if (req.method === "GET" && url.searchParams.get("config") === "1") {
      const config = await loadConfig(false);
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Cache-Control", "no-store");
      return res.status(200).send(JSON.stringify(publicConfig(config)));
    }
    if (req.method === "GET" && url.searchParams.get("verify")) {
      const result = await verifyKey(
        String(url.searchParams.get("verify")).trim().toUpperCase(),
        String(url.searchParams.get("device") || ""));
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Cache-Control", "no-store");
      return res.status(200).send(JSON.stringify(result));
    }
    if (req.method === "GET" && url.searchParams.get("setup") === "1") {
      const host = req.headers["x-forwarded-host"] || req.headers.host;
      const r = await tg("setWebhook", { url: `https://${host}/api/bot` });
      return res.status(200).send("Webhook: " + JSON.stringify(r));
    }
    if (req.method === "POST") {
      await handleUpdate(req.body || {});
      return res.status(200).send("ok");
    }
    return res.status(200).send("KMJ LOGIN REMOTE BOT v7 - running 😈");
  } catch (e) {
    return res.status(200).send("ok");
  }
};
