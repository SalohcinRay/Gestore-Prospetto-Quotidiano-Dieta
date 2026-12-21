/* ==========================================================================
 * CONFIGURAZIONE SINCRONIZZAZIONE CLOUD (INCOLLA QUI L'URL DELL'APPS SCRIPT)
 * ========================================================================== */
const LINK_DRIVE = "https://drive.google.com/file/d/1ZO2dbXD0XsHATb-fyNOu2vpH0QoVIBTy/view?usp=sharing";
const URL_APPS_SCRIPT = "https://script.google.com/macros/s/AKfycbwlP8ZvTcS-s_Y7JevrD_RKL2zGR6XHqXHkDGQvEqFqaRK4c5eYiWUooLAQSOPBRuJQRQ/exec";

/* ==========================================================================
 * VERSIONE APP E COSTANTI GLOBALI
 * ========================================================================== */
const APP_VERSION = "1.7.0";
const SCHEMA_VERSION = 1;
const POPUP_DURATION_MS = 1500;

const FEATURES = {
  splidBalanceCheckEnabled: true
};

const ENT_AMP = "&" + "amp;";
const ENT_LT = "&" + "lt;";
const ENT_GT = "&" + "gt;";
const ENT_QUOT = "&" + "#34;";

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, ENT_AMP)
    .replace(/</g, ENT_LT)
    .replace(/>/g, ENT_GT)
    .replace(/"/g, ENT_QUOT);
}

function getCardsRenderer() {
  if (window.CardsSVG) return window.CardsSVG;
  return {
    renderCardBackSVG: (opts = {}) =>
      `<div class="card-visual" style="background:#faf5e8;border:2px solid #333;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;text-align:center;padding:4px;">${escapeHtml(opts.label || "")}</div>`,
    renderCavalloCardSVG: (suit) =>
      `<div class="card-visual" style="background:#fbf6e8;border:2px solid #333;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;">${escapeHtml(String(suit || "").toUpperCase())}</div>`,
    renderBriscolaFanSVG: () => `<span style="font-size:28px;">🃏</span>`,
    renderGallopingHorseSVG: () => `<span style="font-size:28px;">🐎</span>`
  };
}

/* ==========================================================================
 * COSTANTI GIOCHI, OPZIONI GRAFICHE E UTILITÀ VALUTA
 * ========================================================================== */
const CAVALLI_SUITS = ["coppe", "denari", "spade", "bastoni"];
const CAVALLI_SUIT_LABELS = {
  coppe: "Coppe",
  denari: "Denari",
  spade: "Spade",
  bastoni: "Bastoni"
};

const BRISCOLA_OUTCOME_LABELS = {
  V: "Vittoria",
  S: "Sconfitta",
  V120: "Vittoria 120-0",
  S120: "Sconfitta 120-0"
};

const BG_PATTERNS = [
  { id: "grigio", label: "Grigio W2K", cssClass: "bg-pat-grigio", dark: false },
  { id: "panno-verde", label: "Verde panno", cssClass: "bg-pat-panno-verde", dark: true },
  { id: "feltro-bordeaux", label: "Feltro rosso", cssClass: "bg-pat-feltro-bordeaux", dark: true },
  { id: "blu-notte", label: "Panno blu", cssClass: "bg-pat-blu-notte", dark: true },
  { id: "quadretti", label: "Quadretti", cssClass: "bg-pat-quadretti", dark: false },
  { id: "righe", label: "Righe sobrie", cssClass: "bg-pat-righe", dark: false },
  { id: "losanghe", label: "Losanghe", cssClass: "bg-pat-losanghe", dark: false },
  { id: "legno", label: "Legno noce", cssClass: "bg-pat-legno", dark: true }
];

const FONT_OPTIONS = [
  { id: "sans", label: "Sans Serif (default)", cssVar: "var(--font-sans)" },
  { id: "arial", label: "Arial", cssVar: "var(--font-arial)" },
  { id: "times", label: "Times New Roman", cssVar: "var(--font-times)" },
  { id: "montserrat", label: "Montserrat", cssVar: "var(--font-montserrat)" },
  { id: "sitka", label: "Sitka Heading", cssVar: "var(--font-sitka)" },
  { id: "courier", label: "Courier New", cssVar: "var(--font-courier)" }
];

let gamePrefs = {
  appFontId: "sans",
  briscola: { bgId: "grigio", customPhoto: null, negFormat: "arabic" },
  cavalli: { bgId: "grigio", customPhoto: null }
};

function formatEuro(cents, withPlus = false) {
  const n = Math.trunc(Number(cents) || 0);
  const abs = Math.abs(n);
  const euro = Math.floor(abs / 100);
  const cent = String(abs % 100).padStart(2, "0");
  const base = `€ ${euro},${cent}`;
  if (n < 0) return `−${base}`;
  if (withPlus && n > 0) return `+${base}`;
  return base;
}

function formatSignedInt(val) {
  const n = Math.trunc(Number(val) || 0);
  return n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0";
}

function toClockRoman(num) {
  let n = Math.abs(Math.trunc(Number(num) || 0));
  if (n === 0) return "0";
  const numerals = [
    [1000, "M"],
    [900, "CM"],
    [500, "D"],
    [400, "CD"],
    [100, "C"],
    [90, "XC"],
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IIII"],
    [1, "I"]
  ];
  let out = "";
  for (const [val, sym] of numerals) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}

function formatBriscolaTableScore(val) {
  const n = Math.trunc(Number(val) || 0);
  if (n < 0 && gamePrefs.briscola && gamePrefs.briscola.negFormat === "roman") {
    return toClockRoman(-n);
  }
  return String(n);
}

function formatCentsPlainInput(cents) {
  const abs = Math.abs(Math.trunc(Number(cents) || 0));
  const euro = Math.floor(abs / 100);
  const cent = String(abs % 100).padStart(2, "0");
  return `${euro},${cent}`;
}

function parseBetInputToCents(rawStr) {
  const cleaned = String(rawStr || "").trim().replace(/\./g, ",");
  if (!cleaned) return null;
  const match = /^(\d+)(?:,(\d{0,2}))?$/.exec(cleaned);
  if (!match) return null;
  const euros = parseInt(match[1], 10);
  const decPart = (match[2] || "").padEnd(2, "0");
  const centsPart = parseInt(decPart, 10);
  const total = euros * 100 + centsPart;
  if (!Number.isSafeInteger(total) || total <= 0) return null;
  return total;
}

function formatItalianNamesList(names) {
  if (!names || names.length === 0) return "";
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} e ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}`;
}

function formatShortDateTime(isoStr) {
  try {
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return "";
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const min = String(d.getMinutes()).padStart(2, "0");
    return `${dd}/${mm} ${hh}:${min}`;
  } catch (_) {
    return "";
  }
}

function formatFullDateOnly(isoStr) {
  try {
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return "";
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const yyyy = d.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  } catch (_) {
    return "";
  }
}

function randomToken(len = 6) {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  const arr = new Uint8Array(len);
  if (window.crypto && window.crypto.getRandomValues) {
    window.crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < len; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  let out = "";
  for (let i = 0; i < len; i++) out += chars[arr[i] % chars.length];
  return out;
}

function shuffleInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    let r = 0;
    if (window.crypto && window.crypto.getRandomValues) {
      const u = new Uint32Array(1);
      window.crypto.getRandomValues(u);
      r = u[0] % (i + 1);
    } else {
      r = Math.floor(Math.random() * (i + 1));
    }
    const tmp = arr[i];
    arr[i] = arr[r];
    arr[r] = tmp;
  }
  return arr;
}

function isReservedMortoName(name) {
  const norm = name.trim().toLowerCase();
  return norm === "morto" || norm === "-| morto |-";
}

function resizeImageFileToDataUrl(file, maxSide = 1080, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Impossibile leggere il file immagine."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Formato immagine non supportato."));
      img.onload = () => {
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (!w || !h) {
          reject(new Error("Immagine non valida."));
          return;
        }
        if (w > maxSide || h > maxSide) {
          if (w >= h) {
            h = Math.round((h * maxSide) / w);
            w = maxSide;
          } else {
            w = Math.round((w * maxSide) / h);
            h = maxSide;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        resolve(dataUrl);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/* ==========================================================================
 * REGOLE PUNTEGGIO BRISCOLA A 5, CALCOLO MANO CAVALLI E SPARTIZIONE SPLID
 * ========================================================================== */
function computeBriscolaHandDeltas(callerSlot, calledSlot, outcome) {
  const same = callerSlot === calledSlot;
  const isWin = outcome === "V" || outcome === "V120";
  const mult = outcome === "V120" || outcome === "S120" ? 2 : 1;
  const sign = isWin ? 1 : -1;

  const deltas = [0, 0, 0, 0, 0];
  if (same) {
    for (let i = 0; i < 5; i++) {
      deltas[i] = i === callerSlot ? 4 * mult * sign : -1 * mult * sign;
    }
  } else {
    for (let i = 0; i < 5; i++) {
      if (i === callerSlot) deltas[i] = 2 * mult * sign;
      else if (i === calledSlot) deltas[i] = 1 * mult * sign;
      else deltas[i] = -1 * mult * sign;
    }
  }
  return deltas;
}

function computeCavalliHandDeltas(betCents, choicesMap, winningSuit, deterministicSort = false) {
  const V = Math.trunc(Number(betCents) || 0);
  const winners = [];
  const losers = [];
  const deltas = {};

  for (const [pid, suit] of Object.entries(choicesMap)) {
    if (!suit) continue;
    if (suit === winningSuit) winners.push(pid);
    else losers.push(pid);
  }

  const W = winners.length;
  const L = losers.length;

  if (W === 0) {
    for (const pid of losers) deltas[pid] = 0;
    return deltas;
  }

  for (const pid of losers) {
    deltas[pid] = -V;
  }

  const pot = V * L;
  const baseShare = Math.floor(pot / W);
  const remainder = pot % W;

  const luckyWinners = [...winners];
  if (deterministicSort) {
    luckyWinners.sort();
  } else {
    shuffleInPlace(luckyWinners);
  }
  const luckySet = new Set(luckyWinners.slice(0, remainder));

  for (const pid of winners) {
    deltas[pid] = baseShare + (luckySet.has(pid) ? 1 : 0);
  }

  return deltas;
}

function computeGreedySettlements(balancesMap) {
  const debtors = [];
  const creditors = [];

  for (const [pid, rawCents] of Object.entries(balancesMap || {})) {
    const c = Math.trunc(Number(rawCents) || 0);
    if (c < 0) debtors.push({ playerId: pid, amount: -c });
    else if (c > 0) creditors.push({ playerId: pid, amount: c });
  }

  const transfers = [];
  while (debtors.length > 0 && creditors.length > 0) {
    debtors.sort((a, b) => b.amount - a.amount || a.playerId.localeCompare(b.playerId));
    creditors.sort((a, b) => b.amount - a.amount || a.playerId.localeCompare(b.playerId));

    const d = debtors[0];
    const c = creditors[0];
    const pay = Math.min(d.amount, c.amount);

    if (pay > 0) {
      transfers.push({
        fromId: d.playerId,
        toId: c.playerId,
        cents: pay
      });
    }

    d.amount -= pay;
    c.amount -= pay;
    if (d.amount <= 0) debtors.shift();
    if (c.amount <= 0) creditors.shift();
  }

  return transfers;
}

/* ==========================================================================
 * COLORI PASTELLO CASUALI DEI QUADRATI CAVALLI (solo in memoria)
 * ========================================================================== */
let cavalliColorSessionKey = null;
let cavalliSquareColors = {};

function randomPastelPair() {
  const hue = Math.floor(Math.random() * 360);
  const sat = 52 + Math.floor(Math.random() * 20);
  return {
    bodyBg: `hsl(${hue}, ${sat}%, 85%)`,
    headerBg: `hsl(${hue}, ${sat}%, 93%)`
  };
}

function ensureCavalliSquareColors(sessionId, playerIds) {
  if (sessionId !== cavalliColorSessionKey) {
    cavalliColorSessionKey = sessionId;
    cavalliSquareColors = {};
  }
  for (const pid of playerIds) {
    if (!cavalliSquareColors[pid]) {
      cavalliSquareColors[pid] = randomPastelPair();
    }
  }
}

/* ==========================================================================
 * INDEXEDDB: LOG APPEND-ONLY, METADATI DISPOSITIVO, PREFERENZE E SYNC CLOUD
 * ========================================================================== */
const DB_NAME = "segnapunti_amici_db";
const DB_VERSION = 1;

let dbInstance = null;
let deviceId = "";
let localSeq = 0;
let eventLog = [];
let appState = null;
let storagePersisted = false;
let isSyncing = false;

function openDatabase() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains("events")) {
        db.createObjectStore("events", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("meta")) {
        db.createObjectStore("meta", { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains("prefs")) {
        db.createObjectStore("prefs", { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function idbGetAll(storeName) {
  return new Promise((resolve, reject) => {
    const tx = dbInstance.transaction(storeName, "readonly");
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

function idbGet(storeName, key) {
  return new Promise((resolve, reject) => {
    const tx = dbInstance.transaction(storeName, "readonly");
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result ? req.result.value : undefined);
    req.onerror = () => reject(req.error);
  });
}

function idbPut(storeName, key, value) {
  if (!dbInstance) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const tx = dbInstance.transaction(storeName, "readwrite");
    tx.objectStore(storeName).put({ key, value });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function loadLocalGamePrefs() {
  if (!dbInstance) return;
  try {
    const bPref = await idbGet("prefs", "options_briscola");
    if (bPref && typeof bPref === "object") {
      gamePrefs.briscola = { ...gamePrefs.briscola, ...bPref };
    }
    const cPref = await idbGet("prefs", "options_cavalli");
    if (cPref && typeof cPref === "object") {
      gamePrefs.cavalli = { ...gamePrefs.cavalli, ...cPref };
    }
    const savedFont = await idbGet("prefs", "options_global_font");
    if (typeof savedFont === "string" && savedFont) {
      gamePrefs.appFontId = savedFont;
    } else if (bPref && bPref.fontId) {
      gamePrefs.appFontId = bPref.fontId;
    }
  } catch (err) {
    console.warn("Impossibile caricare le preferenze grafiche:", err);
  }
}

async function saveLocalGamePref(gameKey) {
  try {
    await idbPut("prefs", `options_${gameKey}`, gamePrefs[gameKey]);
  } catch (err) {
    console.warn("Impossibile salvare lo sfondo:", err);
  }
}

async function saveGlobalFontPref(fontId) {
  gamePrefs.appFontId = fontId;
  try {
    await idbPut("prefs", "options_global_font", fontId);
  } catch (err) {
    console.warn("Impossibile salvare il font globale:", err);
  }
}

function compareEvents(a, b) {
  const ta = String(a.ts || "");
  const tb = String(b.ts || "");
  if (ta !== tb) return ta < tb ? -1 : 1;
  const da = String(a.dev || "");
  const db = String(b.dev || "");
  if (da !== db) return da < db ? -1 : 1;
  const sa = Number(a.seq) || 0;
  const sb = Number(b.seq) || 0;
  if (sa !== sb) return sa - sb;
  const ia = String(a.id || "");
  const ib = String(b.id || "");
  if (ia !== ib) return ia < ib ? -1 : 1;
  return 0;
}

function serializeEventLine(ev) {
  return JSON.stringify({
    v: ev.v || SCHEMA_VERSION,
    id: ev.id,
    dev: ev.dev || "",
    ts: ev.ts || "",
    seq: Number(ev.seq) || 0,
    type: ev.type,
    data: ev.data || {}
  });
}

function parseJsonLogText(rawText) {
  const byId = new Map();
  const lines = String(rawText || "").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const obj = JSON.parse(trimmed);
      if (obj && typeof obj === "object" && obj.id && obj.type) {
        const normalized = {
          v: Number(obj.v) || SCHEMA_VERSION,
          id: String(obj.id),
          dev: String(obj.dev || ""),
          ts: String(obj.ts || ""),
          seq: Number(obj.seq) || 0,
          type: String(obj.type),
          data: obj.data && typeof obj.data === "object" ? obj.data : {}
        };
        normalized.raw = serializeEventLine(normalized);
        byId.set(normalized.id, normalized);
      }
    } catch (_) {}
  }
  const list = [...byId.values()];
  list.sort(compareEvents);
  return list;
}

async function replaceAllEventsAtomically(newEventsList) {
  const sorted = [...newEventsList].sort(compareEvents);

  const maxOwnSeq = sorted
    .filter((e) => e.dev === deviceId)
    .reduce((acc, e) => Math.max(acc, Number(e.seq) || 0), localSeq);
  localSeq = maxOwnSeq;

  if (dbInstance) {
    await new Promise((resolve, reject) => {
      const tx = dbInstance.transaction(["events", "meta"], "readwrite");
      const evStore = tx.objectStore("events");
      evStore.clear();
      for (const ev of sorted) {
        evStore.put(ev);
      }
      tx.objectStore("meta").put({ key: "localSeq", value: localSeq });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  eventLog = sorted;
  appState = rebuildState(eventLog);
}

async function appendEvents(items, shouldRender = true) {
  if (!items || items.length === 0) return [];
  const nowBase = Date.now();
  const created = items.map((item, idx) => {
    localSeq += 1;
    const ts = new Date(nowBase + idx).toISOString();
    const id = `${ts}_${deviceId}_${localSeq}_${randomToken(4)}`;
    const ev = {
      v: SCHEMA_VERSION,
      id,
      dev: deviceId,
      ts,
      seq: localSeq,
      type: item.type,
      data: item.data || {}
    };
    ev.raw = serializeEventLine(ev);
    return ev;
  });

  if (dbInstance) {
    await new Promise((resolve, reject) => {
      const tx = dbInstance.transaction(["events", "meta"], "readwrite");
      const evStore = tx.objectStore("events");
      for (const ev of created) {
        evStore.put(ev);
      }
      tx.objectStore("meta").put({ key: "localSeq", value: localSeq });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  eventLog.push(...created);
  eventLog.sort(compareEvents);
  appState = rebuildState(eventLog);
  if (shouldRender) render();
  return created;
}

async function appendEvent(type, data, shouldRender = true) {
  return appendEvents([{ type, data }], shouldRender);
}

/* ==========================================================================
 * SINCRONIZZAZIONE CON GOOGLE APPS SCRIPT
 * ========================================================================== */
function handleSyncButtonTap() {
  if (isSyncing) return;

  const endpoint = String(URL_APPS_SCRIPT || "").trim();
  if (!endpoint) {
    showInfoPopup(
      "Indirizzo mancante",
      "Non è ancora stato configurato URL_APPS_SCRIPT in cima al file app.js. Nessun dato locale è stato toccato."
    );
    return;
  }

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    showInfoPopup(
      "Nessuna connessione",
      "Il telefono risulta offline. Riprova quando hai campo: i dati sul telefono sono al sicuro."
    );
    return;
  }

  showConfirmPopup(
    "Sincronizza dati",
    "Vuoi sincronizzare adesso il registro partite e conti con il cloud condiviso?",
    () => executeCloudSync(endpoint)
  );
}

async function executeCloudSync(endpoint) {
  isSyncing = true;
  render();

  const localBeforeIds = new Set(eventLog.map((e) => e.id));
  const linesToSend = eventLog.map((e) => e.raw || serializeEventLine(e)).join("\n");

  const payload = JSON.stringify({
    driveLink: LINK_DRIVE,
    deviceId,
    lines: linesToSend
  });

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    let resp;
    try {
      resp = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "text/plain;charset=utf-8"
        },
        body: payload,
        redirect: "follow",
        cache: "no-store",
        signal: controller.signal
      });
    } finally {
      clearTimeout(timeoutId);
    }

    if (!resp || !resp.ok) {
      throw new Error(`Risposta server non valida (HTTP ${resp ? resp.status : "?"}).`);
    }

    const respText = await resp.text();
    let resultObj = null;
    try {
      resultObj = JSON.parse(respText);
    } catch (_) {
      throw new Error(
        "Lo script non ha risposto in formato JSON. Verifica che sia pubblicato con accesso «Chiunque»."
      );
    }

    if (!resultObj || resultObj.ok !== true || typeof resultObj.log !== "string") {
      throw new Error(
        resultObj && resultObj.error
          ? String(resultObj.error)
          : "Errore restituito dallo script remoto."
      );
    }

    const mergedEvents = parseJsonLogText(resultObj.log);

    if (localBeforeIds.size > 0 && mergedEvents.length === 0) {
      throw new Error(
        "Il server ha restituito un registro vuoto nonostante avessi dati locali: sincronizzazione annullata per proteggere i tuoi dati."
      );
    }

    const byId = new Map();
    for (const ev of mergedEvents) byId.set(ev.id, ev);
    for (const localEv of eventLog) {
      if (!byId.has(localEv.id)) byId.set(localEv.id, localEv);
    }
    const finalEvents = [...byId.values()].sort(compareEvents);

    let downloadedCount = 0;
    for (const ev of mergedEvents) {
      if (!localBeforeIds.has(ev.id)) downloadedCount += 1;
    }
    const uploadedCount =
      typeof resultObj.addedFromClient === "number"
        ? resultObj.addedFromClient
        : 0;

    await replaceAllEventsAtomically(finalEvents);
    sanitizeCavalliHandChoices();
    if (!appState.briscola.inProgress) resetBriscolaSelection();

    isSyncing = false;
    render();

    showInfoHtmlPopup(
      "Sincronizzazione completata",
      `<div style="line-height:1.5;">
         <div><strong>Righe caricate sul cloud:</strong> ${uploadedCount}</div>
         <div><strong>Nuove righe scaricate:</strong> ${downloadedCount}</div>
         <div style="margin-top:6px;font-size:12px;color:#555;">Totale eventi sincronizzati: ${finalEvents.length}</div>
       </div>`
    );
  } catch (err) {
    isSyncing = false;
    render();
    const isAbort = err && err.name === "AbortError";
    const friendlyMsg = isAbort
      ? "Tempo scaduto (connessione troppo lenta). Nessun dato locale è andato perso."
      : `Impossibile completare la sincronizzazione: ${
          err && err.message ? err.message : "errore di rete"
        }. Nessun dato locale è andato perso.`;
    showInfoPopup("Sincronizzazione non riuscita", friendlyMsg);
  }
}

/* ==========================================================================
 * MOTORE DI RICOSTRUZIONE DELLO STATO, STORICO PARTITE, STATISTICHE E SPLID
 * ========================================================================== */
function evaluateBriscolaMatchRecord(matchRec, voidedEventIds, briscolaEditsMap, resolvePlayerId) {
  const activeHands = [];
  let runningTotals = [0, 0, 0, 0, 0];
  let autoWinSlots = [];

  for (const rawH of matchRec.rawHands) {
    if (voidedEventIds.has(rawH.eventId)) continue;
    if (autoWinSlots.length > 0) continue;

    // Applica in modo silenzioso eventuali modifiche (BRISCOLA_HAND_EDIT) registrate nel log
    const editPatch = briscolaEditsMap ? briscolaEditsMap.get(rawH.eventId) : null;
    const h = editPatch ? { ...rawH, ...editPatch } : rawH;

    const callerSlot = Number(h.callerSlot);
    const calledSlot = Number(h.calledSlot);
    const outcome = h.outcome;
    const deltas = Array.isArray(h.deltas)
      ? h.deltas.map((v) => Math.trunc(Number(v) || 0))
      : computeBriscolaHandDeltas(callerSlot, calledSlot, outcome);

    runningTotals = runningTotals.map((tot, idx) => tot + (deltas[idx] || 0));

    const targetAtHand = Math.trunc(Number(h.targetAtHand) || matchRec.initialTargetScore || 7);
    const maxScore = Math.max(...runningTotals);
    let handWinners = [];
    if (maxScore >= targetAtHand) {
      handWinners = runningTotals
        .map((sc, idx) => (sc === maxScore ? idx : -1))
        .filter((idx) => idx >= 0);
      autoWinSlots = handWinners;
    }

    const resolvedSlots = Array.isArray(h.slots)
      ? h.slots.map((s) => resolvePlayerId(s))
      : [null, null, null, null, null];

    const resolvedCallerId =
      resolvedSlots[callerSlot] !== undefined && resolvedSlots[callerSlot] !== null
        ? resolvedSlots[callerSlot]
        : resolvePlayerId(h.callerId);
    const resolvedCalledId =
      resolvedSlots[calledSlot] !== undefined && resolvedSlots[calledSlot] !== null
        ? resolvedSlots[calledSlot]
        : resolvePlayerId(h.calledId);

    activeHands.push({
      eventId: h.eventId,
      matchId: matchRec.matchId,
      ts: rawH.ts,
      handNumber: activeHands.length + 1,
      slots: resolvedSlots,
      callerSlot,
      calledSlot,
      callerId: resolvedCallerId,
      calledId: resolvedCalledId,
      outcome,
      deltas,
      totalsAfter: [...runningTotals],
      targetAtHand,
      closedMatch: handWinners.length > 0,
      winnerSlots: handWinners
    });
  }

  return {
    activeHands,
    scores: runningTotals,
    winnerSlots: autoWinSlots,
    inProgress: !matchRec.manuallyEnded && autoWinSlots.length === 0
  };
}

function rebuildState(events) {
  const sorted = [...events].sort(compareEvents);

  const mergeMap = new Map();
  for (const ev of sorted) {
    if (ev.type === "PLAYER_MERGE" && ev.data && Array.isArray(ev.data.sourceIds) && ev.data.targetId) {
      for (const srcId of ev.data.sourceIds) {
        if (srcId !== ev.data.targetId) {
          mergeMap.set(srcId, ev.data.targetId);
        }
      }
    }
  }

  function resolvePlayerId(id) {
    if (!id || id === "morto") return id;
    let cur = id;
    const visited = new Set();
    while (mergeMap.has(cur) && !visited.has(cur)) {
      visited.add(cur);
      cur = mergeMap.get(cur);
    }
    return cur;
  }

  const voidedEventIds = new Set();
  const briscolaEditsMap = new Map();
  const cavalliEditsMap = new Map();

  for (const ev of sorted) {
    const d = ev.data || {};
    if (
      (ev.type === "BRISCOLA_HAND_VOID" ||
       ev.type === "CAVALLI_HAND_VOID" ||
       ev.type === "SPLID_PAYMENT_VOID") &&
      d.targetEventId
    ) {
      voidedEventIds.add(d.targetEventId);
    } else if (ev.type === "BRISCOLA_HAND_EDIT" && d.targetEventId) {
      const prev = briscolaEditsMap.get(d.targetEventId) || {};
      const patch = { ...prev };
      if (Array.isArray(d.slots) && d.slots.length === 5) patch.slots = [...d.slots];
      if (d.callerSlot !== undefined) patch.callerSlot = Number(d.callerSlot);
      if (d.calledSlot !== undefined) patch.calledSlot = Number(d.calledSlot);
      if (d.callerId !== undefined) patch.callerId = d.callerId;
      if (d.calledId !== undefined) patch.calledId = d.calledId;
      if (d.outcome !== undefined) patch.outcome = d.outcome;
      if (Array.isArray(d.deltas) && d.deltas.length === 5) patch.deltas = [...d.deltas];
      if (d.targetScore !== undefined) patch.targetAtHand = Math.trunc(Number(d.targetScore));
      briscolaEditsMap.set(d.targetEventId, patch);
    } else if (ev.type === "CAVALLI_HAND_EDIT" && d.targetEventId) {
      const prev = cavalliEditsMap.get(d.targetEventId) || {};
      const patch = { ...prev };
      if (d.betCents !== undefined) patch.betCents = Math.trunc(Number(d.betCents));
      if (d.choices && typeof d.choices === "object") patch.choices = { ...d.choices };
      if (d.winningSuit !== undefined) patch.winningSuit = d.winningSuit;
      if (d.deltas && typeof d.deltas === "object") patch.deltas = { ...d.deltas };
      cavalliEditsMap.set(d.targetEventId, patch);
    }
  }

  const playersById = new Map();

  const briscolaMatchesById = new Map();
  const briscolaMatchOrder = [];

  const briscola = {
    slots: [null, null, null, null, null],
    targetScore: 7,
    inProgress: false,
    manuallyEnded: false,
    currentMatchId: null,
    hands: [],
    scores: [0, 0, 0, 0, 0],
    winnerSlots: []
  };

  const allValidCavalliHands = [];
  const cavalliSessionsById = new Map();
  const cavalliSessionOrder = [];

  function getOrCreateCavalliSessionRec(sessionId, ts, initialRoster = []) {
    const key = sessionId || "cs_default";
    let rec = cavalliSessionsById.get(key);
    if (!rec) {
      rec = {
        sessionId: key,
        startedAt: ts || "",
        manuallyEnded: false,
        initialRoster: [...initialRoster],
        knownPlayers: [...initialRoster],
        rawHands: []
      };
      cavalliSessionsById.set(key, rec);
      cavalliSessionOrder.push(rec);
    }
    return rec;
  }

  const cavalli = {
    roster: [],
    betCents: 50,
    inProgress: false,
    currentSessionId: null,
    sessionPlayers: [],
    sessionBalances: {},
    hands: []
  };

  let rawCavalliSessionHands = [];

  function ensureInSessionPlayers(rawId) {
    const pid = resolvePlayerId(rawId);
    if (!pid || pid === "morto") return;
    if (!cavalli.sessionPlayers.includes(pid)) {
      cavalli.sessionPlayers.push(pid);
    }
    if (cavalli.sessionBalances[pid] === undefined) {
      cavalli.sessionBalances[pid] = 0;
    }
    if (cavalli.currentSessionId && cavalliSessionsById.has(cavalli.currentSessionId)) {
      const sRec = cavalliSessionsById.get(cavalli.currentSessionId);
      if (!sRec.knownPlayers.includes(pid)) sRec.knownPlayers.push(pid);
    }
  }

  function applyCavalliEditAndResolve(rawH) {
    const editPatch = cavalliEditsMap.get(rawH.eventId);
    const eff = editPatch ? { ...rawH, ...editPatch } : rawH;
    const resolvedChoices = {};
    if (eff.choices && typeof eff.choices === "object") {
      for (const [rawPid, suit] of Object.entries(eff.choices)) {
        if (!suit) continue;
        const pid = resolvePlayerId(rawPid);
        if (pid && pid !== "morto") {
          resolvedChoices[pid] = suit;
        }
      }
    }
    const resolvedDeltas = {};
    if (eff.deltas && typeof eff.deltas === "object") {
      for (const [rawPid, rawCents] of Object.entries(eff.deltas)) {
        const pid = resolvePlayerId(rawPid);
        const c = Math.trunc(Number(rawCents) || 0);
        if (pid && pid !== "morto") {
          resolvedDeltas[pid] = (resolvedDeltas[pid] || 0) + c;
        }
      }
    }
    return {
      eventId: rawH.eventId,
      sessionId: rawH.sessionId,
      ts: rawH.ts,
      betCents: Math.trunc(Number(eff.betCents) || 50),
      choices: resolvedChoices,
      winningSuit: eff.winningSuit,
      deltas: resolvedDeltas
    };
  }

  function recomputeCurrentCavalliSession() {
    const balances = {};
    for (const pid of cavalli.sessionPlayers) {
      balances[pid] = 0;
    }
    const activeHands = [];

    for (const rawH of rawCavalliSessionHands) {
      if (voidedEventIds.has(rawH.eventId)) continue;
      const resolved = applyCavalliEditAndResolve(rawH);

      for (const pid of Object.keys(resolved.choices)) {
        if (!cavalli.sessionPlayers.includes(pid)) cavalli.sessionPlayers.push(pid);
        if (balances[pid] === undefined) balances[pid] = 0;
      }
      for (const [pid, c] of Object.entries(resolved.deltas)) {
        if (!cavalli.sessionPlayers.includes(pid)) cavalli.sessionPlayers.push(pid);
        balances[pid] = (balances[pid] || 0) + c;
      }

      activeHands.push(resolved);
    }

    cavalli.hands = activeHands;
    cavalli.sessionBalances = balances;
  }

  const rawSplidPayments = [];
  let lastSessionInitialPlayers = [];

  for (const ev of sorted) {
    const d = ev.data || {};
    switch (ev.type) {
      case "PLAYER_ADD": {
        playersById.set(d.playerId, {
          id: d.playerId,
          name: String(d.name || "").trim(),
          deleted: false,
          mergedInto: null
        });
        break;
      }

      case "PLAYER_REACTIVATE": {
        const target = playersById.get(d.playerId) || playersById.get(resolvePlayerId(d.playerId));
        if (target) {
          target.deleted = false;
          if (d.name) target.name = String(d.name).trim();
        }
        break;
      }

      case "PLAYER_RENAME": {
        const direct = playersById.get(d.playerId);
        if (direct && !direct.mergedInto) {
          direct.name = String(d.name).trim();
        } else {
          const canonical = playersById.get(resolvePlayerId(d.playerId));
          if (canonical) canonical.name = String(d.name).trim();
        }
        break;
      }

      case "PLAYER_DELETE": {
        const p = playersById.get(d.playerId);
        if (p) p.deleted = true;
        const resolvedDel = resolvePlayerId(d.playerId);
        briscola.slots = briscola.slots.map((s) => (s === resolvedDel ? null : s));
        cavalli.roster = cavalli.roster.filter((id) => id !== resolvedDel);
        break;
      }

      case "PLAYER_MERGE": {
        const { sourceIds = [], targetId, name } = d;
        for (const sid of sourceIds) {
          const sp = playersById.get(sid);
          if (sp && sid !== targetId) {
            sp.mergedInto = targetId;
          }
        }
        playersById.set(targetId, {
          id: targetId,
          name: String(name || "").trim(),
          deleted: false,
          mergedInto: null
        });

        const seenSlots = new Set();
        briscola.slots = briscola.slots.map((s) => {
          if (!s || s === "morto") return s;
          const mapped = sourceIds.includes(s) ? targetId : s;
          if (seenSlots.has(mapped)) return null;
          seenSlots.add(mapped);
          return mapped;
        });

        const nextRoster = [];
        for (const id of cavalli.roster) {
          const mapped = sourceIds.includes(id) ? targetId : id;
          if (!nextRoster.includes(mapped)) nextRoster.push(mapped);
        }
        cavalli.roster = nextRoster;

        if (cavalli.currentSessionId) {
          const nextSessPlayers = [];
          for (const id of cavalli.sessionPlayers) {
            const mapped = sourceIds.includes(id) ? targetId : id;
            if (!nextSessPlayers.includes(mapped)) nextSessPlayers.push(mapped);
          }
          cavalli.sessionPlayers = nextSessPlayers;
          recomputeCurrentCavalliSession();
        }
        break;
      }

      case "BRISCOLA_SLOT_SET": {
        const idx = Number(d.slotIndex);
        if (idx >= 0 && idx < 5) {
          const val = d.playerId ? resolvePlayerId(d.playerId) : null;
          if (val && val !== "morto") {
            for (let i = 0; i < 5; i++) {
              if (i !== idx && briscola.slots[i] === val) briscola.slots[i] = null;
            }
          }
          briscola.slots[idx] = val;
        }
        break;
      }

      case "BRISCOLA_TARGET_SET": {
        const t = Math.trunc(Number(d.targetScore));
        if (t >= 1) briscola.targetScore = t;
        break;
      }

      case "BRISCOLA_START": {
        if (briscola.currentMatchId && briscolaMatchesById.has(briscola.currentMatchId)) {
          briscolaMatchesById.get(briscola.currentMatchId).manuallyEnded = true;
        }
        briscola.currentMatchId = d.matchId;
        briscola.manuallyEnded = false;
        if (Array.isArray(d.slots) && d.slots.length === 5) {
          briscola.slots = d.slots.map((s) => (s ? resolvePlayerId(s) : null));
        }
        if (d.targetScore) {
          const t = Math.trunc(Number(d.targetScore));
          if (t >= 1) briscola.targetScore = t;
        }

        const mRec = {
          matchId: d.matchId,
          startedAt: ev.ts,
          initialSlots: [...briscola.slots],
          initialTargetScore: briscola.targetScore,
          manuallyEnded: false,
          rawHands: []
        };
        briscolaMatchesById.set(d.matchId, mRec);
        briscolaMatchOrder.push(mRec);
        break;
      }

      case "BRISCOLA_HAND": {
        const mId = d.matchId || briscola.currentMatchId;
        if (mId && briscolaMatchesById.has(mId)) {
          briscolaMatchesById.get(mId).rawHands.push({
            eventId: ev.id,
            ts: ev.ts,
            slots: Array.isArray(d.slots) ? [...d.slots] : [...briscola.slots],
            callerSlot: Number(d.callerSlot),
            calledSlot: Number(d.calledSlot),
            callerId: d.callerId,
            calledId: d.calledId,
            outcome: d.outcome,
            deltas: d.deltas,
            targetAtHand: Math.trunc(Number(d.targetScore) || briscola.targetScore)
          });
        }
        break;
      }

      case "BRISCOLA_HAND_VOID":
      case "BRISCOLA_HAND_EDIT":
        break;

      case "BRISCOLA_END": {
        const mId = d.matchId || briscola.currentMatchId;
        if (mId && briscolaMatchesById.has(mId)) {
          briscolaMatchesById.get(mId).manuallyEnded = true;
        }
        break;
      }

      case "CAVALLI_ROSTER_ADD": {
        const pid = resolvePlayerId(d.playerId);
        if (pid && !cavalli.roster.includes(pid)) {
          cavalli.roster.push(pid);
        }
        if (cavalli.inProgress && pid) {
          ensureInSessionPlayers(pid);
        }
        break;
      }

      case "CAVALLI_ROSTER_REMOVE": {
        const pid = resolvePlayerId(d.playerId);
        cavalli.roster = cavalli.roster.filter((id) => id !== pid);
        break;
      }

      case "CAVALLI_BET_SET": {
        const c = Math.trunc(Number(d.betCents));
        if (c > 0) cavalli.betCents = c;
        break;
      }

      case "CAVALLI_START": {
        if (cavalli.currentSessionId && cavalliSessionsById.has(cavalli.currentSessionId)) {
          cavalliSessionsById.get(cavalli.currentSessionId).manuallyEnded = true;
        }
        cavalli.inProgress = true;
        cavalli.currentSessionId = d.sessionId;
        if (Array.isArray(d.roster)) {
          const syncedRoster = [];
          for (const rawId of d.roster) {
            const pid = resolvePlayerId(rawId);
            const pObj = playersById.get(pid);
            if (pid && (!pObj || !pObj.deleted) && !syncedRoster.includes(pid)) {
              syncedRoster.push(pid);
            }
          }
          cavalli.roster = syncedRoster;
        }
        cavalli.sessionPlayers = [...cavalli.roster];
        lastSessionInitialPlayers = [...cavalli.roster];
        getOrCreateCavalliSessionRec(d.sessionId, ev.ts, cavalli.roster);
        rawCavalliSessionHands = [];
        recomputeCurrentCavalliSession();
        break;
      }

      case "CAVALLI_HAND": {
        const sId = d.sessionId || cavalli.currentSessionId || "cs_default";
        const rawEntry = {
          eventId: ev.id,
          sessionId: sId,
          ts: ev.ts,
          betCents: Math.trunc(Number(d.betCents) || cavalli.betCents),
          choices: d.choices || {},
          winningSuit: d.winningSuit,
          deltas: d.deltas || {}
        };

        const sRec = getOrCreateCavalliSessionRec(sId, ev.ts, []);
        sRec.rawHands.push(rawEntry);

        if (!voidedEventIds.has(ev.id)) {
          const resolvedHand = applyCavalliEditAndResolve(rawEntry);
          allValidCavalliHands.push(resolvedHand);
          for (const pid of Object.keys(resolvedHand.choices)) {
            if (!sRec.knownPlayers.includes(pid)) sRec.knownPlayers.push(pid);
          }
          for (const pid of Object.keys(resolvedHand.deltas)) {
            if (!sRec.knownPlayers.includes(pid)) sRec.knownPlayers.push(pid);
          }
        }
        if (cavalli.currentSessionId && sId === cavalli.currentSessionId) {
          rawCavalliSessionHands.push(rawEntry);
          recomputeCurrentCavalliSession();
        }
        break;
      }

      case "CAVALLI_HAND_VOID":
      case "CAVALLI_HAND_EDIT": {
        if (cavalli.currentSessionId && (!d.sessionId || d.sessionId === cavalli.currentSessionId)) {
          recomputeCurrentCavalliSession();
        }
        break;
      }

      case "CAVALLI_HAND_ABORT":
        break;

      case "CAVALLI_END": {
        const targetSid = d.sessionId || cavalli.currentSessionId;
        if (targetSid && cavalliSessionsById.has(targetSid)) {
          cavalliSessionsById.get(targetSid).manuallyEnded = true;
        }
        if (cavalli.currentSessionId && (!d.sessionId || d.sessionId === cavalli.currentSessionId)) {
          cavalli.inProgress = false;
        }
        break;
      }

      case "SPLID_PAYMENT": {
        rawSplidPayments.push({
          eventId: ev.id,
          ts: ev.ts,
          sessionId: d.sessionId || null,
          fromId: d.fromId,
          toId: d.toId,
          cents: Math.trunc(Number(d.cents) || 0)
        });
        break;
      }

      case "SPLID_PAYMENT_VOID":
        break;
    }
  }

  if (briscola.currentMatchId && briscolaMatchesById.has(briscola.currentMatchId)) {
    const curRec = briscolaMatchesById.get(briscola.currentMatchId);
    const evalCur = evaluateBriscolaMatchRecord(curRec, voidedEventIds, briscolaEditsMap, resolvePlayerId);
    briscola.manuallyEnded = curRec.manuallyEnded;
    briscola.hands = evalCur.activeHands;
    briscola.scores = evalCur.scores;
    briscola.winnerSlots = evalCur.winnerSlots;
    briscola.inProgress = evalCur.inProgress;
  }

  // STORICO "TUTTE LE PARTITE" (BRISCOLA A 5 E CAVALLI)
  const briscolaHistoryMatches = [];
  let bMatchCounter = 0;
  for (const mRec of briscolaMatchOrder) {
    const evalM = evaluateBriscolaMatchRecord(mRec, voidedEventIds, briscolaEditsMap, resolvePlayerId);
    if (evalM.activeHands.length === 0) continue;
    bMatchCounter += 1;
    briscolaHistoryMatches.push({
      matchNumber: bMatchCounter,
      matchId: mRec.matchId,
      startedAt: mRec.startedAt || evalM.activeHands[0].ts || "",
      inProgress: mRec.matchId === briscola.currentMatchId && evalM.inProgress,
      winnerSlots: evalM.winnerSlots,
      scores: evalM.scores,
      hands: evalM.activeHands
    });
  }

  const cavalliHistorySessions = [];
  let cSessionCounter = 0;
  for (const sRec of cavalliSessionOrder) {
    const activeHands = [];
    const sessionNetBalances = {};
    const participants = new Set(sRec.knownPlayers.map((id) => resolvePlayerId(id)).filter(Boolean));

    for (const rawH of sRec.rawHands) {
      if (voidedEventIds.has(rawH.eventId)) continue;
      const resolved = applyCavalliEditAndResolve(rawH);
      for (const pid of Object.keys(resolved.choices)) participants.add(pid);
      for (const [pid, c] of Object.entries(resolved.deltas)) {
        participants.add(pid);
        sessionNetBalances[pid] = (sessionNetBalances[pid] || 0) + c;
      }
      activeHands.push({
        ...resolved,
        handNumber: activeHands.length + 1
      });
    }

    if (activeHands.length === 0) continue;
    cSessionCounter += 1;
    cavalliHistorySessions.push({
      sessionNumber: cSessionCounter,
      sessionId: sRec.sessionId,
      startedAt: sRec.startedAt || activeHands[0].ts || "",
      inProgress: sRec.sessionId === cavalli.currentSessionId && cavalli.inProgress,
      knownPlayers: [...participants],
      sessionNetBalances,
      hands: activeHands
    });
  }

  // SPLID
  const lastSessionId = cavalli.currentSessionId;
  const historicalBalances = {};
  const lastSessionBalances = {};

  if (lastSessionId) {
    for (const rawPid of lastSessionInitialPlayers) {
      const pid = resolvePlayerId(rawPid);
      if (pid && pid !== "morto") {
        lastSessionBalances[pid] = 0;
        if (historicalBalances[pid] === undefined) historicalBalances[pid] = 0;
      }
    }
    for (const pid of cavalli.sessionPlayers) {
      if (pid && pid !== "morto") {
        lastSessionBalances[pid] = 0;
        if (historicalBalances[pid] === undefined) historicalBalances[pid] = 0;
      }
    }
  }

  for (const ch of allValidCavalliHands) {
    for (const [rawPid, rawCents] of Object.entries(ch.deltas || {})) {
      const pid = resolvePlayerId(rawPid);
      if (!pid || pid === "morto") continue;
      const c = Math.trunc(Number(rawCents) || 0);
      historicalBalances[pid] = (historicalBalances[pid] || 0) + c;
      if (lastSessionId && ch.sessionId === lastSessionId) {
        lastSessionBalances[pid] = (lastSessionBalances[pid] || 0) + c;
      }
    }
  }

  const activeSplidPayments = [];
  for (const pay of rawSplidPayments) {
    if (voidedEventIds.has(pay.eventId)) continue;
    const fromId = resolvePlayerId(pay.fromId);
    const toId = resolvePlayerId(pay.toId);
    const amount = pay.cents;
    if (!fromId || !toId || fromId === toId || amount <= 0) continue;

    historicalBalances[fromId] = (historicalBalances[fromId] || 0) + amount;
    historicalBalances[toId] = (historicalBalances[toId] || 0) - amount;

    if (lastSessionId && pay.sessionId === lastSessionId) {
      lastSessionBalances[fromId] = (lastSessionBalances[fromId] || 0) + amount;
      lastSessionBalances[toId] = (lastSessionBalances[toId] || 0) - amount;
    }

    activeSplidPayments.push({
      eventId: pay.eventId,
      ts: pay.ts,
      sessionId: pay.sessionId,
      fromId,
      toId,
      cents: amount
    });
  }

  const splid = {
    lastSessionId,
    lastSessionBalances,
    historicalBalances,
    payments: activeSplidPayments
  };

  // STATISTICHE BRISCOLA A 5
  const briscolaStatsMap = new Map();
  function getOrCreateBriscolaStat(pid) {
    let st = briscolaStatsMap.get(pid);
    if (!st) {
      const pObj = playersById.get(pid);
      st = {
        playerId: pid,
        name: pObj ? pObj.name : pid,
        totalPoints: 0,
        matchesPlayed: 0,
        matchesWon: 0,
        handsPlayed: 0,
        handsWon: 0,
        roles: {
          caller: { played: 0, won: 0, points: 0 },
          called: { played: 0, won: 0, points: 0 },
          popolo: { played: 0, won: 0, points: 0 }
        }
      };
      briscolaStatsMap.set(pid, st);
    }
    return st;
  }

  for (const mRec of briscolaMatchOrder) {
    const evalM = evaluateBriscolaMatchRecord(mRec, voidedEventIds, briscolaEditsMap, resolvePlayerId);
    if (evalM.activeHands.length === 0) continue;

    const matchParticipants = new Set();

    for (const h of evalM.activeHands) {
      const callerWin = h.outcome === "V" || h.outcome === "V120";
      const selfCall = h.callerSlot === h.calledSlot;

      for (let col = 0; col < 5; col++) {
        const pid = h.slots[col];
        if (!pid || pid === "morto") continue;

        matchParticipants.add(pid);
        const st = getOrCreateBriscolaStat(pid);
        const pts = h.deltas[col] || 0;

        let roleKey = "popolo";
        let wonThisHand = false;

        if (col === h.callerSlot) {
          roleKey = "caller";
          wonThisHand = callerWin;
        } else if (!selfCall && col === h.calledSlot) {
          roleKey = "called";
          wonThisHand = callerWin;
        } else {
          roleKey = "popolo";
          wonThisHand = !callerWin;
        }

        st.totalPoints += pts;
        st.handsPlayed += 1;
        if (wonThisHand) st.handsWon += 1;

        st.roles[roleKey].played += 1;
        if (wonThisHand) st.roles[roleKey].won += 1;
        st.roles[roleKey].points += pts;
      }
    }

    for (const pid of matchParticipants) {
      getOrCreateBriscolaStat(pid).matchesPlayed += 1;
    }

    if (evalM.winnerSlots.length > 0) {
      const lastHand = evalM.activeHands[evalM.activeHands.length - 1];
      const winnerIdsSet = new Set();
      for (const winCol of evalM.winnerSlots) {
        const winPid = lastHand.slots[winCol];
        if (winPid && winPid !== "morto") {
          winnerIdsSet.add(winPid);
        }
      }
      for (const winPid of winnerIdsSet) {
        getOrCreateBriscolaStat(winPid).matchesWon += 1;
      }
    }
  }

  // STATISTICHE CAVALLI
  const cavalliStatsMap = new Map();
  function getOrCreateCavalliStat(pid) {
    let st = cavalliStatsMap.get(pid);
    if (!st) {
      const pObj = playersById.get(pid);
      st = {
        playerId: pid,
        name: pObj ? pObj.name : pid,
        handsPlayed: 0,
        handsWon: 0,
        totalCents: 0
      };
      cavalliStatsMap.set(pid, st);
    }
    return st;
  }

  for (const ch of allValidCavalliHands) {
    const perPlayerParticipation = new Map();
    for (const [rawPid, suit] of Object.entries(ch.choices || {})) {
      if (!suit) continue;
      const pid = resolvePlayerId(rawPid);
      if (!pid || pid === "morto") continue;
      const prevWon = perPlayerParticipation.get(pid) || false;
      perPlayerParticipation.set(pid, prevWon || suit === ch.winningSuit);
    }

    for (const [pid, won] of perPlayerParticipation.entries()) {
      const st = getOrCreateCavalliStat(pid);
      st.handsPlayed += 1;
      if (won) st.handsWon += 1;
    }

    for (const [rawPid, rawCents] of Object.entries(ch.deltas || {})) {
      const pid = resolvePlayerId(rawPid);
      if (!pid || pid === "morto") continue;
      const c = Math.trunc(Number(rawCents) || 0);
      const st = getOrCreateCavalliStat(pid);
      st.totalCents += c;
    }
  }

  cavalli.roster = cavalli.roster.filter((pid) => {
    const p = playersById.get(pid);
    return Boolean(p && !p.deleted && !p.mergedInto);
  });

  const allNonMergedPlayers = [];
  const activePlayers = [];
  for (const p of playersById.values()) {
    if (!p.mergedInto) {
      allNonMergedPlayers.push(p);
      if (!p.deleted) activePlayers.push(p);
    }
  }

  activePlayers.sort((a, b) => a.name.localeCompare(b.name, "it", { sensitivity: "base" }));
  allNonMergedPlayers.sort((a, b) => a.name.localeCompare(b.name, "it", { sensitivity: "base" }));

  return {
    playersById,
    allNonMergedPlayers,
    activePlayers,
    resolvePlayerId,
    briscola,
    cavalli,
    splid,
    history: {
      briscola: briscolaHistoryMatches,
      cavalli: cavalliHistorySessions
    },
    stats: {
      briscola: [...briscolaStatsMap.values()].filter((s) => s.handsPlayed > 0),
      cavalli: [...cavalliStatsMap.values()].filter((s) => s.handsPlayed > 0)
    }
  };
}

function isAnyGameInProgress() {
  if (!appState) return false;
  return Boolean(appState.briscola.inProgress || appState.cavalli.inProgress);
}

function getBriscolaSlotDisplay(slotValue, fallbackText = "") {
  if (slotValue === "morto") {
    return { label: "-| Morto |-", isMorto: true, isEmpty: false };
  }
  if (!slotValue) {
    return { label: fallbackText, isMorto: false, isEmpty: true };
  }
  const p = appState.playersById.get(slotValue);
  return {
    label: p ? p.name : fallbackText,
    isMorto: false,
    isEmpty: !p
  };
}

function getPlayerNameById(pid) {
  if (pid === "morto") return "-| Morto |-";
  if (!pid) return "?";
  const p = appState.playersById.get(pid);
  return p ? p.name : pid;
}

/* ==========================================================================
 * STATO UI LOCALE DI GIOCO, TENDA MENU, NAVIGAZIONE E POPUP
 * ========================================================================== */
let currentGame = "briscola";
let currentScreen = "game";

let briscolaStatsSort = "points_desc";
let cavalliStatsSort = "euros_desc";

let splidViewMode = "ultima";
let splidShowProposals = false;

const selectedPlayerIds = new Set();

let briscolaSelection = {
  callerSlot: null,
  calledSlot: null
};

function resetBriscolaSelection() {
  briscolaSelection.callerSlot = null;
  briscolaSelection.calledSlot = null;
}

let cavalliHandUI = {
  phase: "choosing",
  choices: {}
};

function resetCavalliHandUI() {
  cavalliHandUI.phase = "choosing";
  cavalliHandUI.choices = {};
}

function sanitizeCavalliHandChoices() {
  if (!appState) return;
  const activeSet = new Set(appState.cavalli.roster);
  const cleaned = {};
  for (const [rawPid, suit] of Object.entries(cavalliHandUI.choices)) {
    const pid = appState.resolvePlayerId(rawPid);
    if (activeSet.has(pid) && CAVALLI_SUITS.includes(suit)) {
      cleaned[pid] = suit;
    }
  }
  cavalliHandUI.choices = cleaned;
  if (!appState.cavalli.inProgress) {
    cavalliHandUI.phase = "choosing";
    cavalliHandUI.choices = {};
  }
}

let flashTimer = null;
function showFlash(text) {
  const el = document.getElementById("flash-msg");
  if (!el) return;
  el.textContent = text;
  el.classList.add("visible");
  if (flashTimer) clearTimeout(flashTimer);
  flashTimer = setTimeout(() => {
    el.classList.remove("visible");
  }, POPUP_DURATION_MS);
}

let activeModalCancel = null;
let modalAutoTimer = null;

function closePopup() {
  if (modalAutoTimer) {
    clearTimeout(modalAutoTimer);
    modalAutoTimer = null;
  }
  activeModalCancel = null;
  const overlay = document.getElementById("modal-overlay");
  if (!overlay) return;
  overlay.classList.add("hidden");
  const modalWin = overlay.querySelector(".modal-window");
  if (modalWin) modalWin.classList.remove("modal-window-wide");
  document.getElementById("modal-body").innerHTML = "";
  document.getElementById("modal-actions").innerHTML = "";
}

function showTimedPopup(title, messageHtml, durationMs = POPUP_DURATION_MS, onClose = null) {
  closePopup();
  document.getElementById("modal-title").textContent = title;
  document.getElementById("modal-body").innerHTML = messageHtml;
  document.getElementById("modal-actions").innerHTML = "";
  document.getElementById("modal-overlay").classList.remove("hidden");
  activeModalCancel = () => {
    closePopup();
    if (onClose) onClose();
  };
  modalAutoTimer = setTimeout(() => {
    closePopup();
    if (onClose) onClose();
  }, durationMs);
}

function showInfoPopup(title, messageText) {
  closePopup();
  document.getElementById("modal-title").textContent = title;
  const body = document.getElementById("modal-body");
  body.textContent = messageText;
  const actions = document.getElementById("modal-actions");
  const okBtn = document.createElement("button");
  okBtn.type = "button";
  okBtn.className = "w2k-btn";
  okBtn.textContent = "OK";
  okBtn.onclick = () => closePopup();
  actions.appendChild(okBtn);
  activeModalCancel = () => closePopup();
  document.getElementById("modal-overlay").classList.remove("hidden");
}

function showInfoHtmlPopup(title, messageHtml) {
  closePopup();
  document.getElementById("modal-title").textContent = title;
  document.getElementById("modal-body").innerHTML = messageHtml;
  const actions = document.getElementById("modal-actions");
  const okBtn = document.createElement("button");
  okBtn.type = "button";
  okBtn.className = "w2k-btn";
  okBtn.textContent = "OK";
  okBtn.onclick = () => closePopup();
  actions.appendChild(okBtn);
  activeModalCancel = () => closePopup();
  document.getElementById("modal-overlay").classList.remove("hidden");
}

function showConfirmPopup(title, messageText, onYes, onNo = null) {
  closePopup();
  document.getElementById("modal-title").textContent = title;
  document.getElementById("modal-body").textContent = messageText;
  const actions = document.getElementById("modal-actions");

  const yesBtn = document.createElement("button");
  yesBtn.type = "button";
  yesBtn.className = "w2k-btn";
  yesBtn.textContent = "Sì";
  yesBtn.onclick = () => {
    closePopup();
    if (onYes) onYes();
  };

  const noBtn = document.createElement("button");
  noBtn.type = "button";
  noBtn.className = "w2k-btn";
  noBtn.textContent = "No";
  noBtn.onclick = () => {
    closePopup();
    if (onNo) onNo();
  };

  actions.append(yesBtn, noBtn);
  activeModalCancel = () => {
    closePopup();
    if (onNo) onNo();
  };
  document.getElementById("modal-overlay").classList.remove("hidden");
}

function showInputPopup({ title, label, initialValue = "", suggestions = [], validateAndSubmit }) {
  closePopup();
  document.getElementById("modal-title").textContent = title;
  const body = document.getElementById("modal-body");

  const lbl = document.createElement("div");
  lbl.textContent = label;
  body.appendChild(lbl);

  const input = document.createElement("input");
  input.type = "text";
  input.className = "modal-input";
  input.value = initialValue;
  input.autocomplete = "off";
  body.appendChild(input);

  if (suggestions.length > 0) {
    const chipsWrap = document.createElement("div");
    chipsWrap.className = "merge-chips";
    for (const s of suggestions) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "w2k-btn merge-chip";
      chip.textContent = s;
      chip.onclick = () => {
        input.value = s;
        errBox.textContent = "";
        input.focus();
      };
      chipsWrap.appendChild(chip);
    }
    body.appendChild(chipsWrap);
  }

  const errBox = document.createElement("div");
  errBox.className = "modal-error";
  body.appendChild(errBox);

  const tryConfirm = async () => {
    const errMsg = await validateAndSubmit(input.value);
    if (errMsg) {
      errBox.textContent = errMsg;
      input.focus();
    } else {
      closePopup();
    }
  };

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      tryConfirm();
    }
  });

  const okBtn = document.createElement("button");
  okBtn.type = "button";
  okBtn.className = "w2k-btn";
  okBtn.textContent = "OK";
  okBtn.onclick = tryConfirm;

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "w2k-btn";
  cancelBtn.textContent = "Annulla";
  cancelBtn.onclick = () => closePopup();

  const actionsContainer = document.getElementById("modal-actions");
  actionsContainer.append(okBtn, cancelBtn);
  activeModalCancel = () => closePopup();

  document.getElementById("modal-overlay").classList.remove("hidden");
  setTimeout(() => {
    input.focus();
    input.select();
  }, 30);
}

function navigateTo(nextScreen, nextGame = currentGame) {
  if (nextScreen === currentScreen && nextGame === currentGame) return;
  if (currentScreen === "giocatori" && nextScreen !== "giocatori") {
    selectedPlayerIds.clear();
  }
  if (nextScreen === "splid" && currentScreen !== "splid") {
    splidViewMode = "ultima";
    splidShowProposals = false;
  }
  currentScreen = nextScreen;
  currentGame = nextGame;
  armBackGuard();
  render();
}

function armBackGuard() {
  try {
    history.pushState({ segnapuntiGuard: true }, "");
  } catch (_) {}
}

window.addEventListener("popstate", () => {
  if (activeModalCancel) {
    activeModalCancel();
    armBackGuard();
    return;
  }
  if (currentScreen === "giocatori" && selectedPlayerIds.size > 0) {
    selectedPlayerIds.clear();
    render();
    armBackGuard();
    return;
  }
  if (
    currentScreen === "statistiche" ||
    currentScreen === "splid" ||
    currentScreen === "storico_partite"
  ) {
    currentScreen = "gestione";
    render();
    armBackGuard();
    return;
  }
  if (currentScreen !== "game") {
    currentScreen = "game";
    render();
  }
  armBackGuard();
});

/* ==========================================================================
 * COORDINATE DINAMICHE TENDA E APPLICAZIONE TEMA GRAFICO
 * ========================================================================== */
function updateCurtainGeometry() {
  const appEl = document.getElementById("app");
  const topBar = document.getElementById("top-bar");
  const bottomBar = document.getElementById("bottom-bar");
  if (!appEl || !topBar || !bottomBar) return;

  const topPx = topBar.offsetTop + topBar.offsetHeight;
  const partialBottomPx = Math.max(3, appEl.clientHeight - bottomBar.offsetTop + 2);

  appEl.style.setProperty("--curtain-top", `${topPx}px`);
  appEl.style.setProperty("--curtain-bottom-partial", `${partialBottomPx}px`);
}

window.addEventListener("resize", updateCurtainGeometry);

function applyVisualPrefs(mainEl) {
  const fontOpt = FONT_OPTIONS.find((f) => f.id === gamePrefs.appFontId) || FONT_OPTIONS[0];
  document.documentElement.style.setProperty("--app-font", fontOpt.cssVar);

  for (const pat of BG_PATTERNS) {
    mainEl.classList.remove(pat.cssClass);
  }
  mainEl.classList.remove("bg-pat-custom-photo", "dark-game-bg");
  mainEl.style.backgroundImage = "";

  const pref = gamePrefs[currentGame] || gamePrefs.briscola;
  if (pref.bgId === "custom" && pref.customPhoto) {
    mainEl.classList.add("bg-pat-custom-photo", "dark-game-bg");
    mainEl.style.backgroundImage = `url("${pref.customPhoto}")`;
  } else {
    const pat = BG_PATTERNS.find((p) => p.id === pref.bgId) || BG_PATTERNS[0];
    mainEl.classList.add(pat.cssClass);
    if (pat.dark) {
      mainEl.classList.add("dark-game-bg");
    }
  }
}

/* ==========================================================================
 * LOGICA MENU "GIOCATORI"
 * ========================================================================== */
function openAddPlayerDialog() {
  showInputPopup({
    title: "Aggiungi giocatore",
    label: "Nome del giocatore:",
    initialValue: "",
    validateAndSubmit: async (rawVal) => {
      const name = rawVal.trim();
      if (!name) return "Il nome non può essere vuoto.";
      if (isReservedMortoName(name)) return "Nome riservato al gioco.";

      const lower = name.toLowerCase();
      const existing = appState.allNonMergedPlayers.find(
        (p) => p.name.toLowerCase() === lower
      );

      if (existing) {
        if (!existing.deleted) {
          return "Nome già presente in anagrafica.";
        }
        await appendEvent("PLAYER_REACTIVATE", {
          playerId: existing.id,
          name
        });
        showFlash("Giocatore riattivato");
        return null;
      }

      const newId = `p_${Date.now().toString(36)}_${randomToken(5)}`;
      await appendEvent("PLAYER_ADD", { playerId: newId, name });
      return null;
    }
  });
}

function openRenamePlayerDialog() {
  if (selectedPlayerIds.size !== 1) return;
  const playerId = [...selectedPlayerIds][0];
  const player = appState.playersById.get(playerId);
  if (!player) return;

  showInputPopup({
    title: "Rinomina giocatore",
    label: "Correggi il nome:",
    initialValue: player.name,
    validateAndSubmit: async (rawVal) => {
      const newName = rawVal.trim();
      if (!newName) return "Il nome non può essere vuoto.";
      if (isReservedMortoName(newName)) return "Nome riservato al gioco.";

      if (newName === player.name) {
        selectedPlayerIds.clear();
        render();
        return null;
      }

      const lower = newName.toLowerCase();
      const conflict = appState.allNonMergedPlayers.find(
        (other) => other.id !== player.id && other.name.toLowerCase() === lower
      );
      if (conflict) {
        return "Nome già in uso; per unire due giocatori usa Fondi";
      }

      await appendEvent("PLAYER_RENAME", { playerId: player.id, name: newName });
      selectedPlayerIds.clear();
      render();
      return null;
    }
  });
}

function openDeletePlayersFlow() {
  if (selectedPlayerIds.size < 1 || isAnyGameInProgress()) return;
  const ids = [...selectedPlayerIds];

  if (FEATURES.splidBalanceCheckEnabled) {
    const nonZero = ids
      .map((id) => ({
        player: appState.playersById.get(id),
        balance: Math.trunc(Number(appState.splid.historicalBalances[id]) || 0)
      }))
      .filter((x) => x.player && x.balance !== 0);

    if (nonZero.length > 0) {
      const listStr = nonZero
        .map((x) => `${x.player.name} (${formatEuro(x.balance, true)})`)
        .join(", ");
      showInfoPopup(
        "Impossibile eliminare",
        `Per eliminare un giocatore il suo saldo storico in Splid deve essere € 0,00. Giocatori con saldo aperto: ${listStr}.`
      );
      return;
    }
  }

  const names = ids
    .map((id) => appState.playersById.get(id)?.name)
    .filter(Boolean);
  const msg =
    names.length === 1
      ? `Eliminare "${names[0]}" dall'elenco dei giocatori selezionabili?`
      : `Eliminare i ${names.length} giocatori selezionati (${names.join(", ")})?`;

  showConfirmPopup("Conferma eliminazione", msg, async () => {
    const batch = ids.map((playerId) => ({
      type: "PLAYER_DELETE",
      data: { playerId }
    }));
    selectedPlayerIds.clear();
    await appendEvents(batch);
  });
}

function openMergePlayersFlow() {
  if (selectedPlayerIds.size < 2 || isAnyGameInProgress()) return;
  const sourceIds = [...selectedPlayerIds];
  const sourceNames = sourceIds
    .map((id) => appState.playersById.get(id)?.name)
    .filter(Boolean);

  showConfirmPopup(
    "Conferma fusione",
    `Vuoi fondere ${sourceNames.join(", ")} in un unico giocatore? L'operazione sommerà statistiche e saldi.`,
    () => {
      showInputPopup({
        title: "Fondi giocatori",
        label: "Scegli o scrivi il nuovo nome:",
        initialValue: sourceNames[0] || "",
        suggestions: sourceNames,
        validateAndSubmit: async (rawVal) => {
          const mergedName = rawVal.trim();
          if (!mergedName) return "Il nome non può essere vuoto.";
          if (isReservedMortoName(mergedName)) return "Nome riservato al gioco.";

          const lower = mergedName.toLowerCase();
          const sourceSet = new Set(sourceIds);

          const conflict = appState.allNonMergedPlayers.find(
            (other) => !sourceSet.has(other.id) && other.name.toLowerCase() === lower
          );
          if (conflict) {
            return "Nome già in uso da un altro giocatore non incluso nella fusione.";
          }

          const targetId = `p_${Date.now().toString(36)}_${randomToken(5)}`;
          selectedPlayerIds.clear();
          await appendEvent("PLAYER_MERGE", {
            sourceIds,
            targetId,
            name: mergedName
          });
          return null;
        }
      });
    }
  );
}

/* ==========================================================================
 * LOGICA BRISCOLA A 5
 * ========================================================================== */
async function handleBriscolaStartOrStop() {
  const b = appState.briscola;

  if (!b.inProgress) {
    const allFilled = b.slots.every((s) => Boolean(s));
    if (!allFilled) {
      showFlash("Scegli i 5 giocatori in Gestione");
      return;
    }
    resetBriscolaSelection();
    const matchId = `bm_${Date.now().toString(36)}_${randomToken(5)}`;
    await appendEvent("BRISCOLA_START", {
      matchId,
      slots: [...b.slots],
      targetScore: b.targetScore
    });
    return;
  }

  showConfirmPopup(
    "Termina partita",
    "Vuoi terminare la partita di Briscola a 5 in corso?",
    async () => {
      resetBriscolaSelection();
      await appendEvent("BRISCOLA_END", {
        matchId: b.currentMatchId
      });
    }
  );
}

function handleBriscolaCardTap(slotIndex) {
  if (!appState.briscola.inProgress) return;

  if (!appState.briscola.slots[slotIndex]) {
    showFlash("Scegli i 5 giocatori in Gestione");
    return;
  }

  if (briscolaSelection.callerSlot === null) {
    briscolaSelection.callerSlot = slotIndex;
    render();
  } else if (briscolaSelection.calledSlot === null) {
    briscolaSelection.calledSlot = slotIndex;
    render();
  } else {
    showFlash("Oh il gioco non è solo chiamare!");
  }
}

async function handleBriscolaOutcomeTap(outcomeCode) {
  const b = appState.briscola;
  if (!b.inProgress) return;

  if (briscolaSelection.callerSlot === null || briscolaSelection.calledSlot === null) {
    showFlash("Chi ha chiamato chi?????");
    return;
  }

  if (!b.slots.every((s) => Boolean(s))) {
    showFlash("Scegli i 5 giocatori in Gestione");
    return;
  }

  const callerSlot = briscolaSelection.callerSlot;
  const calledSlot = briscolaSelection.calledSlot;
  const deltas = computeBriscolaHandDeltas(callerSlot, calledSlot, outcomeCode);

  const currentSlotsSnapshot = [...b.slots];
  const callerId = currentSlotsSnapshot[callerSlot];
  const calledId = currentSlotsSnapshot[calledSlot];
  const isWinOutcome = outcomeCode === "V" || outcomeCode === "V120";

  let handWinnerSlotIndices = [];
  if (isWinOutcome) {
    handWinnerSlotIndices =
      callerSlot === calledSlot ? [callerSlot] : [callerSlot, calledSlot];
  } else {
    for (let i = 0; i < 5; i++) {
      if (i !== callerSlot && i !== calledSlot) handWinnerSlotIndices.push(i);
    }
  }
  const handWinnerNames = handWinnerSlotIndices.map(
    (idx) => getBriscolaSlotDisplay(currentSlotsSnapshot[idx]).label
  );

  resetBriscolaSelection();

  await appendEvent("BRISCOLA_HAND", {
    matchId: b.currentMatchId,
    slots: currentSlotsSnapshot,
    callerSlot,
    calledSlot,
    callerId,
    calledId,
    outcome: outcomeCode,
    deltas,
    targetScore: b.targetScore
  });

  const updatedB = appState.briscola;
  const matchJustWon = updatedB.winnerSlots && updatedB.winnerSlots.length > 0;
  const matchWinnerNames = matchJustWon
    ? updatedB.winnerSlots.map((idx) => getBriscolaSlotDisplay(updatedB.slots[idx]).label)
    : [];

  const complimentiHtml = `
    <div class="popup-centered-msg">
      <div class="popup-centered-title">Complimenti</div>
      <div class="popup-centered-names">${escapeHtml(handWinnerNames.join(", "))}</div>
    </div>
  `;

  showTimedPopup("Mano conclusa", complimentiHtml, POPUP_DURATION_MS, () => {
    if (matchJustWon && matchWinnerNames.length > 0) {
      const verb = matchWinnerNames.length === 1 ? "ha vinto" : "hanno vinto";
      const winText = `${formatItalianNamesList(matchWinnerNames)} ${verb}`;
      showInfoHtmlPopup(
        "Fine partita",
        `<div class="popup-centered-msg">
           <div class="popup-centered-names" style="font-size:17px;">${escapeHtml(winText)}</div>
         </div>`
      );
    }
  });
}

function openBriscolaSlotPicker(slotIndex) {
  const b = appState.briscola;
  const currentVal = b.slots[slotIndex];

  const occupiedElsewhere = new Set();
  for (let i = 0; i < 5; i++) {
    if (i !== slotIndex && b.slots[i] && b.slots[i] !== "morto") {
      occupiedElsewhere.add(b.slots[i]);
    }
  }

  closePopup();
  document.getElementById("modal-title").textContent = `Scelta giocatore — Slot ${slotIndex + 1}`;
  const body = document.getElementById("modal-body");

  const list = document.createElement("div");
  list.className = "picker-list";

  const selectValue = async (newPlayerId) => {
    closePopup();
    if (newPlayerId === currentVal) return;
    await appendEvent("BRISCOLA_SLOT_SET", {
      slotIndex,
      playerId: newPlayerId
    });
  };

  const mortoBtn = document.createElement("button");
  mortoBtn.type = "button";
  mortoBtn.className =
    "picker-item morto-option" + (currentVal === "morto" ? " current" : "");
  mortoBtn.innerHTML = `<span>-| Morto |-</span><span>${currentVal === "morto" ? "✓" : ""}</span>`;
  mortoBtn.onclick = () => selectValue("morto");
  list.appendChild(mortoBtn);

  const availablePlayers = appState.activePlayers.filter(
    (p) => !occupiedElsewhere.has(p.id)
  );

  for (const p of availablePlayers) {
    const item = document.createElement("button");
    item.type = "button";
    const isCur = currentVal === p.id;
    item.className = "picker-item" + (isCur ? " current" : "");
    item.innerHTML = `<span>${escapeHtml(p.name)}</span><span>${isCur ? "✓" : ""}</span>`;
    item.onclick = () => selectValue(p.id);
    list.appendChild(item);
  }

  if (currentVal && !b.inProgress) {
    const clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.className = "picker-item clear-option";
    clearBtn.textContent = "— Svuota slot —";
    clearBtn.onclick = () => selectValue(null);
    list.appendChild(clearBtn);
  }

  body.appendChild(list);

  if (appState.activePlayers.length === 0) {
    const note = document.createElement("div");
    note.style.fontSize = "12px";
    note.style.color = "#555";
    note.style.marginTop = "6px";
    note.textContent = "Suggerimento: aggiungi i tuoi amici nel menu «Giocatori».";
    body.appendChild(note);
  }

  const actions = document.getElementById("modal-actions");
  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "w2k-btn";
  cancelBtn.textContent = "Annulla";
  cancelBtn.onclick = () => closePopup();
  actions.appendChild(cancelBtn);

  activeModalCancel = () => closePopup();
  document.getElementById("modal-overlay").classList.remove("hidden");
}

async function updateBriscolaTargetScore(newTarget) {
  const parsed = Math.trunc(Number(newTarget));
  if (!Number.isFinite(parsed) || parsed < 1) {
    render();
    return;
  }
  if (parsed === appState.briscola.targetScore) {
    render();
    return;
  }
  await appendEvent("BRISCOLA_TARGET_SET", { targetScore: parsed });
}

function handleBriscolaUndoLastHand() {
  const b = appState.briscola;
  if (!b.currentMatchId || b.hands.length === 0) return;

  const lastHand = b.hands[b.hands.length - 1];
  const willReopen = lastHand.closedMatch && !b.manuallyEnded;
  const extraMsg = willReopen
    ? " La partita chiusa da questa mano verrà riaperta."
    : "";

  showConfirmPopup(
    "Annulla ultima mano",
    `Vuoi annullare la mano #${b.hands.length} e ripristinare i punteggi precedenti?${extraMsg}`,
    async () => {
      resetBriscolaSelection();
      await appendEvent("BRISCOLA_HAND_VOID", {
        matchId: b.currentMatchId,
        targetEventId: lastHand.eventId
      });
      showFlash(willReopen ? "Mano annullata — partita riaperta" : "Ultima mano annullata");
    }
  );
}

/* ==========================================================================
 * LOGICA CAVALLI
 * ========================================================================== */
async function handleCavalliStartOrStop() {
  const c = appState.cavalli;

  if (!c.inProgress) {
    if (c.roster.length === 0) {
      showFlash("Aggiungi i giocatori in Gestione");
      return;
    }
    resetCavalliHandUI();
    const sessionId = `cs_${Date.now().toString(36)}_${randomToken(5)}`;
    cavalliColorSessionKey = null;
    await appendEvent("CAVALLI_START", {
      sessionId,
      roster: [...c.roster]
    });
    return;
  }

  const handRunning =
    cavalliHandUI.phase === "awaiting_winner" ||
    Object.keys(cavalliHandUI.choices).length > 0;
  const extraWarn =
    cavalliHandUI.phase === "awaiting_winner"
      ? " Attenzione: la mano attualmente in corso verrà scartata."
      : handRunning
      ? " Le scelte non ancora avviate verranno scartate."
      : "";

  showConfirmPopup(
    "Termina sessione",
    `Vuoi chiudere la sessione di Cavalli e aprire Splid?${extraWarn}`,
    async () => {
      resetCavalliHandUI();
      await appendEvent(
        "CAVALLI_END",
        { sessionId: c.currentSessionId },
        false
      );
      navigateTo("splid", "cavalli");
    }
  );
}

function openCavalliHorseChoicePopup(suit) {
  const c = appState.cavalli;
  if (!c.inProgress || cavalliHandUI.phase !== "choosing") return;

  const sessionRosterPlayers = c.roster
    .map((pid) => appState.playersById.get(pid))
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name, "it", { sensitivity: "base" }));

  if (sessionRosterPlayers.length === 0) {
    showFlash("Aggiungi i giocatori in Gestione");
    return;
  }

  closePopup();
  document.getElementById("modal-title").textContent = `Cavallo di ${CAVALLI_SUIT_LABELS[suit]}`;
  const body = document.getElementById("modal-body");

  const list = document.createElement("div");
  list.className = "picker-list";

  const renderRows = () => {
    list.innerHTML = "";
    for (const p of sessionRosterPlayers) {
      const chosenSuit = cavalliHandUI.choices[p.id] || null;
      const isCheckedHere = chosenSuit === suit;
      const chosenOtherSuit = chosenSuit && chosenSuit !== suit ? chosenSuit : null;

      const rowBtn = document.createElement("button");
      rowBtn.type = "button";
      rowBtn.className = "picker-item" + (isCheckedHere ? " current" : "");

      const leftSpan = document.createElement("span");
      leftSpan.textContent = p.name;
      rowBtn.appendChild(leftSpan);

      if (chosenOtherSuit) {
        const noteSpan = document.createElement("span");
        noteSpan.className = "other-suit-note";
        noteSpan.textContent = CAVALLI_SUIT_LABELS[chosenOtherSuit];
        rowBtn.appendChild(noteSpan);
      }

      const chk = document.createElement("span");
      chk.className = "player-check";
      chk.textContent = isCheckedHere ? "✓" : "";
      rowBtn.appendChild(chk);

      rowBtn.onclick = () => {
        if (cavalliHandUI.choices[p.id] === suit) {
          delete cavalliHandUI.choices[p.id];
        } else {
          cavalliHandUI.choices[p.id] = suit;
        }
        renderRows();
      };

      list.appendChild(rowBtn);
    }
  };

  renderRows();
  body.appendChild(list);

  const actions = document.getElementById("modal-actions");
  const okBtn = document.createElement("button");
  okBtn.type = "button";
  okBtn.className = "w2k-btn";
  okBtn.textContent = "OK";
  okBtn.onclick = () => {
    closePopup();
    render();
  };
  actions.appendChild(okBtn);

  activeModalCancel = () => {
    closePopup();
    render();
  };
  document.getElementById("modal-overlay").classList.remove("hidden");
}

function handleCavalliHandStartBtn() {
  const c = appState.cavalli;
  if (!c.inProgress || cavalliHandUI.phase !== "choosing") return;

  sanitizeCavalliHandChoices();
  const distinctSuits = new Set(Object.values(cavalliHandUI.choices));

  if (distinctSuits.size < 2) {
    showFlash("Selezionare almeno 2 cavalli");
    return;
  }

  cavalliHandUI.phase = "awaiting_winner";
  render();
}

async function handleCavalliWinningHorseTap(winningSuit) {
  const c = appState.cavalli;
  if (!c.inProgress || cavalliHandUI.phase !== "awaiting_winner") return;

  const snapshotChoices = { ...cavalliHandUI.choices };
  const betCents = c.betCents;
  const deltas = computeCavalliHandDeltas(betCents, snapshotChoices, winningSuit);

  resetCavalliHandUI();

  await appendEvent("CAVALLI_HAND", {
    sessionId: c.currentSessionId,
    betCents,
    choices: snapshotChoices,
    winningSuit,
    deltas
  });
}

function handleCavalliCardTap(suit) {
  const c = appState.cavalli;
  if (!c.inProgress) return;
  if (cavalliHandUI.phase === "choosing") {
    openCavalliHorseChoicePopup(suit);
  } else if (cavalliHandUI.phase === "awaiting_winner") {
    handleCavalliWinningHorseTap(suit);
  }
}

function handleCavalliBetInputCommit(inputEl) {
  const c = appState.cavalli;
  const prevCents = c.betCents;
  const prevFormatted = formatCentsPlainInput(prevCents);

  if (cavalliHandUI.phase === "awaiting_winner") {
    inputEl.value = prevFormatted;
    return;
  }

  const parsedCents = parseBetInputToCents(inputEl.value);
  if (parsedCents === null || parsedCents === prevCents) {
    inputEl.value = prevFormatted;
    return;
  }

  const formattedDisplay = formatEuro(parsedCents, false);
  inputEl.value = formatCentsPlainInput(parsedCents);

  showConfirmPopup(
    "Modifica valore giocata",
    `Il valore della giocata è stato modificato in ${formattedDisplay}. Confermare`,
    async () => {
      await appendEvent("CAVALLI_BET_SET", { betCents: parsedCents });
    },
    () => {
      render();
    }
  );
}

function openCavalliAddRosterPicker() {
  const c = appState.cavalli;
  const inRosterSet = new Set(c.roster);
  const available = appState.activePlayers.filter((p) => !inRosterSet.has(p.id));

  if (available.length === 0) {
    showInfoPopup(
      "Aggiungi giocatore",
      appState.activePlayers.length === 0
        ? "Nessun giocatore in Anagrafica. Vai prima nel menu «Giocatori» per crearli."
        : "Tutti i giocatori dell'Anagrafica sono già presenti nella lista di Cavalli."
    );
    return;
  }

  closePopup();
  document.getElementById("modal-title").textContent = "Aggiungi a Cavalli";
  const body = document.getElementById("modal-body");

  const list = document.createElement("div");
  list.className = "picker-list";

  for (const p of available) {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "picker-item";
    item.innerHTML = `<span>${escapeHtml(p.name)}</span><span class="circle-symbol" style="color:#1f7a1f;">+</span>`;
    item.onclick = async () => {
      closePopup();
      await appendEvent("CAVALLI_ROSTER_ADD", { playerId: p.id });
    };
    list.appendChild(item);
  }

  body.appendChild(list);

  const actions = document.getElementById("modal-actions");
  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "w2k-btn";
  cancelBtn.textContent = "Annulla";
  cancelBtn.onclick = () => closePopup();
  actions.appendChild(cancelBtn);

  activeModalCancel = () => closePopup();
  document.getElementById("modal-overlay").classList.remove("hidden");
}

async function handleCavalliRemoveFromRoster(playerId) {
  if (
    cavalliHandUI.phase === "awaiting_winner" &&
    Boolean(cavalliHandUI.choices[playerId])
  ) {
    showFlash("Concludi prima la mano in corso");
    return;
  }

  if (cavalliHandUI.choices[playerId]) {
    delete cavalliHandUI.choices[playerId];
  }

  await appendEvent("CAVALLI_ROSTER_REMOVE", { playerId });
}

function handleCavalliUndoLastHand() {
  const c = appState.cavalli;
  if (!c.currentSessionId) return;

  if (c.inProgress && cavalliHandUI.phase === "awaiting_winner") {
    showConfirmPopup(
      "Annulla mano in corso",
      "Annullare l'attesa del cavallo vincente e tornare alla scelta dei cavalli mantenendo le scelte attuali?",
      async () => {
        cavalliHandUI.phase = "choosing";
        await appendEvent("CAVALLI_HAND_ABORT", {
          sessionId: c.currentSessionId
        });
        showFlash("Tornato alla scelta cavalli");
        if (currentScreen !== "game") navigateTo("game", "cavalli");
      }
    );
    return;
  }

  if (c.hands.length === 0) return;
  const lastHand = c.hands[c.hands.length - 1];

  showConfirmPopup(
    "Annulla ultima mano",
    c.inProgress
      ? `Vuoi stornare la corsa #${c.hands.length}, ripristinare i saldi precedenti e ricaricare le scelte di quella mano?`
      : `Vuoi stornare la corsa #${c.hands.length} dell'ultima sessione e aggiornare i saldi?`,
    async () => {
      await appendEvent(
        "CAVALLI_HAND_VOID",
        {
          sessionId: c.currentSessionId,
          targetEventId: lastHand.eventId
        },
        false
      );

      if (appState.cavalli.inProgress) {
        const activeSet = new Set(appState.cavalli.roster);
        const restored = {};
        for (const [pid, suit] of Object.entries(lastHand.choices || {})) {
          if (activeSet.has(pid) && CAVALLI_SUITS.includes(suit)) {
            restored[pid] = suit;
          }
        }
        cavalliHandUI.phase = "choosing";
        cavalliHandUI.choices = restored;
        showFlash("Ultima mano stornata");
        if (currentScreen !== "game") navigateTo("game", "cavalli");
        else render();
      } else {
        showFlash("Ultima corsa stornata");
        render();
      }
    }
  );
}

/* ==========================================================================
 * MODIFICA E CANCELLAZIONE MANI DA "TUTTE LE PARTITE" (TRACCIA SUL LOG)
 * ========================================================================== */
function confirmVoidBriscolaHandFromHistory(matchObj, handObj) {
  showConfirmPopup(
    "Cancella mano",
    `Vuoi cancellare la Mano #${handObj.handNumber} della Partita #${matchObj.matchNumber}? Statistiche e punteggi verranno ricalcolati.`,
    async () => {
      await appendEvent("BRISCOLA_HAND_VOID", {
        matchId: matchObj.matchId,
        targetEventId: handObj.eventId
      });
      showFlash("Mano cancellata");
    }
  );
}

function confirmVoidCavalliHandFromHistory(sessionObj, handObj) {
  showConfirmPopup(
    "Cancella mano",
    `Vuoi cancellare la Corsa #${handObj.handNumber} della Sessione #${sessionObj.sessionNumber}? Statistiche e saldi Splid verranno ricalcolati.`,
    async () => {
      await appendEvent("CAVALLI_HAND_VOID", {
        sessionId: sessionObj.sessionId,
        targetEventId: handObj.eventId
      });
      showFlash("Corsa cancellata");
    }
  );
}

function openEditBriscolaHandDialog(matchObj, handObj) {
  closePopup();
  const overlay = document.getElementById("modal-overlay");
  const modalWin = overlay.querySelector(".modal-window");
  if (modalWin) modalWin.classList.add("modal-window-wide");

  document.getElementById("modal-title").textContent =
    `Modifica Mano #${handObj.handNumber} — Partita #${matchObj.matchNumber}`;
  const body = document.getElementById("modal-body");

  const editSlots = [...handObj.slots];
  let editCallerSlot = handObj.callerSlot;
  let editCalledSlot = handObj.calledSlot;
  let editOutcome = handObj.outcome || "V";

  const candidatePlayers = [...appState.allNonMergedPlayers];

  const wrap = document.createElement("div");
  wrap.className = "edit-hand-dialog-scroll";

  // Sezione 5 slot della mano (espandibile se si vuole correggere un giocatore seduto)
  const slotsDetails = document.createElement("details");
  slotsDetails.className = "edit-slots-details";
  const slotsSummary = document.createElement("summary");
  slotsSummary.textContent = "Giocatori ai 5 posti in questa mano";
  slotsDetails.appendChild(slotsSummary);

  const slotsContainer = document.createElement("div");
  slotsContainer.className = "edit-slots-grid";
  const slotSelectEls = [];

  for (let i = 0; i < 5; i++) {
    const row = document.createElement("div");
    row.className = "edit-slot-row";
    const lbl = document.createElement("span");
    lbl.className = "edit-slot-lbl";
    lbl.textContent = `Slot ${i + 1}:`;

    const sel = document.createElement("select");
    sel.className = "w2k-select";

    const optMorto = document.createElement("option");
    optMorto.value = "morto";
    optMorto.textContent = "-| Morto |-";
    if (editSlots[i] === "morto") optMorto.selected = true;
    sel.appendChild(optMorto);

    for (const p of candidatePlayers) {
      const opt = document.createElement("option");
      opt.value = p.id;
      opt.textContent = p.name + (p.deleted ? " (arch.)" : "");
      if (editSlots[i] === p.id) opt.selected = true;
      sel.appendChild(opt);
    }

    sel.onchange = () => {
      editSlots[i] = sel.value;
      refreshCallerCalledSelectOptions();
      renderPreview();
    };

    slotSelectEls.push(sel);
    row.append(lbl, sel);
    slotsContainer.appendChild(row);
  }
  slotsDetails.appendChild(slotsContainer);
  wrap.appendChild(slotsDetails);

  // Chiamante
  const grpCaller = document.createElement("div");
  grpCaller.className = "modal-field-group";
  grpCaller.innerHTML = `<label class="modal-field-label">Chiamante:</label>`;
  const selCaller = document.createElement("select");
  selCaller.className = "w2k-select";
  selCaller.style.width = "100%";
  selCaller.onchange = () => {
    editCallerSlot = Number(selCaller.value);
    renderPreview();
  };
  grpCaller.appendChild(selCaller);
  wrap.appendChild(grpCaller);

  // Chiamato
  const grpCalled = document.createElement("div");
  grpCalled.className = "modal-field-group";
  grpCalled.innerHTML = `<label class="modal-field-label">Chiamato (stesso nome = chiamata in mano):</label>`;
  const selCalled = document.createElement("select");
  selCalled.className = "w2k-select";
  selCalled.style.width = "100%";
  selCalled.onchange = () => {
    editCalledSlot = Number(selCalled.value);
    renderPreview();
  };
  grpCalled.appendChild(selCalled);
  wrap.appendChild(grpCalled);

  // Esito
  const grpOut = document.createElement("div");
  grpOut.className = "modal-field-group";
  grpOut.innerHTML = `<label class="modal-field-label">Esito per il chiamante:</label>`;
  const selOut = document.createElement("select");
  selOut.className = "w2k-select";
  selOut.style.width = "100%";
  for (const [code, label] of Object.entries(BRISCOLA_OUTCOME_LABELS)) {
    const opt = document.createElement("option");
    opt.value = code;
    opt.textContent = label;
    if (code === editOutcome) opt.selected = true;
    selOut.appendChild(opt);
  }
  selOut.onchange = () => {
    editOutcome = selOut.value;
    renderPreview();
  };
  grpOut.appendChild(selOut);
  wrap.appendChild(grpOut);

  // Box riepilogo chi vince / chi perde
  const previewBox = document.createElement("div");
  previewBox.className = "edit-preview-box";
  wrap.appendChild(previewBox);

  const errBox = document.createElement("div");
  errBox.className = "modal-error";
  wrap.appendChild(errBox);

  function refreshCallerCalledSelectOptions() {
    selCaller.innerHTML = "";
    selCalled.innerHTML = "";
    for (let i = 0; i < 5; i++) {
      const name = getPlayerNameById(editSlots[i]);
      const opt1 = document.createElement("option");
      opt1.value = String(i);
      opt1.textContent = `${name} (Slot ${i + 1})`;
      if (i === editCallerSlot) opt1.selected = true;
      selCaller.appendChild(opt1);

      const opt2 = document.createElement("option");
      opt2.value = String(i);
      opt2.textContent = `${name} (Slot ${i + 1})`;
      if (i === editCalledSlot) opt2.selected = true;
      selCalled.appendChild(opt2);
    }
  }

  function renderPreview() {
    errBox.textContent = "";
    const deltas = computeBriscolaHandDeltas(editCallerSlot, editCalledSlot, editOutcome);
    const winners = [];
    const losers = [];
    for (let i = 0; i < 5; i++) {
      const name = getPlayerNameById(editSlots[i]);
      const d = deltas[i];
      if (d > 0) winners.push(`${name} (${formatSignedInt(d)})`);
      else if (d < 0) losers.push(`${name} (${formatSignedInt(d)})`);
    }
    previewBox.innerHTML = `
      <div class="edit-preview-line pos"><strong>Vincono:</strong> ${escapeHtml(winners.join(", "))}</div>
      <div class="edit-preview-line neg"><strong>Perdono:</strong> ${escapeHtml(losers.join(", "))}</div>
    `;
  }

  refreshCallerCalledSelectOptions();
  renderPreview();
  body.appendChild(wrap);

  const trySave = async () => {
    const realPlayersSeen = new Set();
    for (let i = 0; i < 5; i++) {
      const pid = editSlots[i];
      if (!pid) {
        errBox.textContent = "Tutti i 5 slot devono avere un giocatore o Morto.";
        return;
      }
      if (pid !== "morto") {
        if (realPlayersSeen.has(pid)) {
          errBox.textContent = `${getPlayerNameById(pid)} è presente in due slot diversi.`;
          return;
        }
        realPlayersSeen.add(pid);
      }
    }

    const newDeltas = computeBriscolaHandDeltas(editCallerSlot, editCalledSlot, editOutcome);
    const newCallerId = editSlots[editCallerSlot];
    const newCalledId = editSlots[editCalledSlot];

    closePopup();
    await appendEvent("BRISCOLA_HAND_EDIT", {
      matchId: matchObj.matchId,
      targetEventId: handObj.eventId,
      slots: [...editSlots],
      callerSlot: editCallerSlot,
      calledSlot: editCalledSlot,
      callerId: newCallerId,
      calledId: newCalledId,
      outcome: editOutcome,
      deltas: newDeltas,
      targetScore: handObj.targetAtHand
    });
    showFlash("Mano modificata");
  };

  const actions = document.getElementById("modal-actions");
  const saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.className = "w2k-btn";
  saveBtn.textContent = "Salva";
  saveBtn.onclick = trySave;

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "w2k-btn";
  cancelBtn.textContent = "Annulla";
  cancelBtn.onclick = () => closePopup();

  actions.append(saveBtn, cancelBtn);
  activeModalCancel = () => closePopup();
  overlay.classList.remove("hidden");
}

function openEditCavalliHandDialog(sessionObj, handObj) {
  closePopup();
  const overlay = document.getElementById("modal-overlay");
  const modalWin = overlay.querySelector(".modal-window");
  if (modalWin) modalWin.classList.add("modal-window-wide");

  document.getElementById("modal-title").textContent =
    `Modifica Corsa #${handObj.handNumber} — Sessione #${sessionObj.sessionNumber}`;
  const body = document.getElementById("modal-body");

  const editChoices = { ...handObj.choices };
  let editWinningSuit = handObj.winningSuit || "coppe";

  // Raccoglie i giocatori coinvolti nella mano e nella sessione
  const shownPlayerIdsSet = new Set([
    ...Object.keys(handObj.choices || {}),
    ...Object.keys(handObj.deltas || {}),
    ...(sessionObj.knownPlayers || [])
  ]);

  const wrap = document.createElement("div");
  wrap.className = "edit-hand-dialog-scroll";

  // Riga superiore: Puntata + Cavallo vincente
  const topControls = document.createElement("div");
  topControls.className = "edit-cavalli-top-grid";

  const grpBet = document.createElement("div");
  grpBet.innerHTML = `<label class="modal-field-label">Puntata (€):</label>`;
  const betInput = document.createElement("input");
  betInput.type = "text";
  betInput.inputMode = "decimal";
  betInput.className = "modal-input";
  betInput.style.marginTop = "0";
  betInput.style.padding = "5px 7px";
  betInput.style.fontSize = "14px";
  betInput.value = formatCentsPlainInput(handObj.betCents);
  betInput.oninput = () => renderPreview();
  grpBet.appendChild(betInput);

  const grpWin = document.createElement("div");
  grpWin.innerHTML = `<label class="modal-field-label">Cavallo vincente:</label>`;
  const selWin = document.createElement("select");
  selWin.className = "w2k-select";
  selWin.style.width = "100%";
  for (const s of CAVALLI_SUITS) {
    const opt = document.createElement("option");
    opt.value = s;
    opt.textContent = CAVALLI_SUIT_LABELS[s];
    if (s === editWinningSuit) opt.selected = true;
    selWin.appendChild(opt);
  }
  selWin.onchange = () => {
    editWinningSuit = selWin.value;
    renderPlayerChoicesList();
    renderPreview();
  };
  grpWin.appendChild(selWin);

  topControls.append(grpBet, grpWin);
  wrap.appendChild(topControls);

  const playersLbl = document.createElement("div");
  playersLbl.className = "modal-field-label";
  playersLbl.style.marginTop = "6px";
  playersLbl.textContent = "Scelte giocatori (chi vince ha il cavallo vincente):";
  wrap.appendChild(playersLbl);

  const playersListBox = document.createElement("div");
  playersListBox.className = "edit-cavalli-players-box";
  wrap.appendChild(playersListBox);

  // Tendina per aggiungere un eventuale altro giocatore dell'anagrafica non ancora in lista
  const addExtraWrap = document.createElement("div");
  addExtraWrap.className = "edit-add-player-row";
  wrap.appendChild(addExtraWrap);

  const previewBox = document.createElement("div");
  previewBox.className = "edit-preview-box";
  wrap.appendChild(previewBox);

  const errBox = document.createElement("div");
  errBox.className = "modal-error";
  wrap.appendChild(errBox);

  function renderAddExtraDropdown() {
    addExtraWrap.innerHTML = "";
    const remaining = appState.allNonMergedPlayers.filter((p) => !shownPlayerIdsSet.has(p.id));
    if (remaining.length === 0) return;

    const selExtra = document.createElement("select");
    selExtra.className = "w2k-select";
    const defOpt = document.createElement("option");
    defOpt.value = "";
    defOpt.textContent = "+ Aggiungi un altro giocatore alla mano…";
    selExtra.appendChild(defOpt);

    for (const p of remaining) {
      const opt = document.createElement("option");
      opt.value = p.id;
      opt.textContent = p.name;
      selExtra.appendChild(opt);
    }

    selExtra.onchange = () => {
      const pid = selExtra.value;
      if (!pid) return;
      shownPlayerIdsSet.add(pid);
      const loseDefault = CAVALLI_SUITS.find((s) => s !== editWinningSuit) || "coppe";
      editChoices[pid] = loseDefault;
      renderPlayerChoicesList();
      renderAddExtraDropdown();
      renderPreview();
    };
    addExtraWrap.appendChild(selExtra);
  }

  function renderPlayerChoicesList() {
    playersListBox.innerHTML = "";
    const sortedIds = [...shownPlayerIdsSet].sort((a, b) =>
      getPlayerNameById(a).localeCompare(getPlayerNameById(b), "it", { sensitivity: "base" })
    );

    for (const pid of sortedIds) {
      const row = document.createElement("div");
      const curSuit = editChoices[pid] || "";
      const isWin = curSuit && curSuit === editWinningSuit;
      const isLose = curSuit && curSuit !== editWinningSuit;
      row.className =
        "edit-cavalli-player-row" + (isWin ? " row-win" : isLose ? " row-lose" : " row-out");

      const nameSpan = document.createElement("span");
      nameSpan.className = "edit-cavalli-pname";
      nameSpan.textContent = getPlayerNameById(pid);

      const sel = document.createElement("select");
      sel.className = "w2k-select edit-cavalli-pselect";

      const optOut = document.createElement("option");
      optOut.value = "";
      optOut.textContent = "— Non gioca —";
      if (!curSuit) optOut.selected = true;
      sel.appendChild(optOut);

      for (const s of CAVALLI_SUITS) {
        const opt = document.createElement("option");
        opt.value = s;
        const winTag = s === editWinningSuit ? " ★ (Vince)" : "";
        opt.textContent = CAVALLI_SUIT_LABELS[s] + winTag;
        if (curSuit === s) opt.selected = true;
        sel.appendChild(opt);
      }

      sel.onchange = () => {
        if (!sel.value) {
          delete editChoices[pid];
        } else {
          editChoices[pid] = sel.value;
        }
        renderPlayerChoicesList();
        renderPreview();
      };

      row.append(nameSpan, sel);
      playersListBox.appendChild(row);
    }
  }

  function computeCleanChoices() {
    const cleaned = {};
    for (const [pid, suit] of Object.entries(editChoices)) {
      if (suit && CAVALLI_SUITS.includes(suit)) {
        cleaned[pid] = suit;
      }
    }
    return cleaned;
  }

  function computePreviewOrSaveDeltas(parsedBet, cleanedChoices) {
    // Se i vincitori, i perdenti, il seme vincente e la puntata coincidono esattamente con quelli attuali,
    // conserva l'assegnazione originale degli eventuali centesimi di resto indivisibile
    const origKeys = Object.keys(handObj.choices || {}).filter((k) => handObj.choices[k]);
    const newKeys = Object.keys(cleanedChoices);
    let sameStructure =
      parsedBet === handObj.betCents &&
      editWinningSuit === handObj.winningSuit &&
      origKeys.length === newKeys.length;
    if (sameStructure) {
      for (const k of newKeys) {
        if ((handObj.choices || {})[k] !== cleanedChoices[k]) {
          sameStructure = false;
          break;
        }
      }
    }
    if (sameStructure) {
      return { ...handObj.deltas };
    }
    return computeCavalliHandDeltas(parsedBet, cleanedChoices, editWinningSuit, true);
  }

  function renderPreview() {
    errBox.textContent = "";
    const parsedBet = parseBetInputToCents(betInput.value);
    if (parsedBet === null) {
      previewBox.innerHTML = `<div class="edit-preview-line neg">Inserisci una puntata valida (es. 0,50).</div>`;
      return;
    }
    const cleaned = computeCleanChoices();
    const participantsCount = Object.keys(cleaned).length;
    if (participantsCount < 2) {
      previewBox.innerHTML = `<div class="edit-preview-line neg">Servono almeno 2 giocatori in gara.</div>`;
      return;
    }

    const deltas = computePreviewOrSaveDeltas(parsedBet, cleaned);
    const winners = [];
    const losers = [];
    const neutrals = [];

    for (const pid of Object.keys(cleaned)) {
      const c = deltas[pid] || 0;
      const nm = getPlayerNameById(pid);
      if (c > 0) winners.push(`${nm} (${formatEuro(c, true)})`);
      else if (c < 0) losers.push(`${nm} (${formatEuro(c, false)})`);
      else neutrals.push(`${nm} (€ 0,00)`);
    }

    if (winners.length === 0) {
      previewBox.innerHTML = `
        <div class="edit-preview-line"><strong>Nessun vincitore</strong> su ${escapeHtml(CAVALLI_SUIT_LABELS[editWinningSuit])} (€ 0,00 per tutti i ${participantsCount} giocatori).</div>
      `;
    } else {
      previewBox.innerHTML = `
        <div class="edit-preview-line pos"><strong>Vincono (${winners.length}):</strong> ${escapeHtml(winners.join(", "))}</div>
        <div class="edit-preview-line neg"><strong>Perdono (${losers.length}):</strong> ${escapeHtml(losers.join(", ") || "nessuno")}</div>
      `;
    }
  }

  renderPlayerChoicesList();
  renderAddExtraDropdown();
  renderPreview();
  body.appendChild(wrap);

  const trySave = async () => {
    const parsedBet = parseBetInputToCents(betInput.value);
    if (parsedBet === null) {
      errBox.textContent = "Inserisci una puntata valida maggiore di 0 (es. 0,50).";
      betInput.focus();
      return;
    }
    const cleaned = computeCleanChoices();
    const distinctSuits = new Set(Object.values(cleaned));
    if (Object.keys(cleaned).length < 2) {
      errBox.textContent = "Seleziona almeno 2 giocatori partecipanti.";
      return;
    }
    // Se nessuno ha puntato il cavallo vincente è valido (mano nulla da € 0,00),
    // ma se tutti hanno puntato lo stesso identico cavallo vincente nessuno perde: chiediamo almeno 2 cavalli scelti se possibile
    if (distinctSuits.size < 2 && distinctSuits.has(editWinningSuit)) {
      errBox.textContent = "Non possono aver scelto tutti quanti lo stesso cavallo vincente (nessun perdente).";
      return;
    }

    const newDeltas = computePreviewOrSaveDeltas(parsedBet, cleaned);

    closePopup();
    await appendEvent("CAVALLI_HAND_EDIT", {
      sessionId: sessionObj.sessionId,
      targetEventId: handObj.eventId,
      betCents: parsedBet,
      choices: cleaned,
      winningSuit: editWinningSuit,
      deltas: newDeltas
    });
    showFlash("Corsa modificata");
  };

  const actions = document.getElementById("modal-actions");
  const saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.className = "w2k-btn";
  saveBtn.textContent = "Salva";
  saveBtn.onclick = trySave;

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "w2k-btn";
  cancelBtn.textContent = "Annulla";
  cancelBtn.onclick = () => closePopup();

  actions.append(saveBtn, cancelBtn);
  activeModalCancel = () => closePopup();
  overlay.classList.remove("hidden");
}

/* ==========================================================================
 * SCHERMATA "TUTTE LE PARTITE" (BRISCOLA A 5 E CAVALLI)
 * ========================================================================== */
function renderTutteLePartiteScreen(container) {
  const gameTitle = currentGame === "briscola" ? "Briscola a 5" : "Cavalli";
  const wrap = document.createElement("div");
  wrap.className = "menu-screen";
  wrap.style.height = "100%";

  wrap.appendChild(
    createMenuHeaderBar("Tutte le Partite", gameTitle, null, createBackToGestioneButton())
  );

  const scrollList = document.createElement("div");
  scrollList.className = "stats-cards-scroll";

  if (currentGame === "briscola") {
    const matches = [...appState.history.briscola].reverse();

    if (matches.length === 0) {
      const empty = document.createElement("div");
      empty.className = "w2k-box players-empty";
      empty.textContent = "Nessuna mano di Briscola a 5 registrata finora.";
      scrollList.appendChild(empty);
    } else {
      for (const m of matches) {
        const box = document.createElement("div");
        box.className = "history-session-card";

        const dateLabel = formatFullDateOnly(m.startedAt) || "";
        let statusTag = "";
        if (m.inProgress) {
          statusTag = "In corso";
        } else if (m.winnerSlots && m.winnerSlots.length > 0) {
          const lastH = m.hands[m.hands.length - 1];
          const winNames = m.winnerSlots.map((idx) => getPlayerNameById(lastH.slots[idx]));
          statusTag = `Vinta da ${winNames.join(", ")}`;
        } else {
          statusTag = `${m.hands.length} mani`;
        }

        const header = document.createElement("div");
        header.className = "history-session-header";
        header.innerHTML = `
          <div>
            <strong>Partita #${m.matchNumber}</strong>
            ${dateLabel ? `<span class="history-session-date">• ${escapeHtml(dateLabel)}</span>` : ""}
          </div>
          <span class="history-session-badge">${escapeHtml(statusTag)}</span>
        `;
        box.appendChild(header);

        const handsWrap = document.createElement("div");
        handsWrap.className = "history-hands-list";

        for (const h of m.hands) {
          const row = document.createElement("div");
          row.className = "history-hand-row";

          const callerName = getPlayerNameById(h.slots[h.callerSlot]);
          const calledName = getPlayerNameById(h.slots[h.calledSlot]);
          const isSelf = h.callerSlot === h.calledSlot;
          const callDesc = isSelf
            ? `${callerName} (in mano)`
            : `${callerName} → ${calledName}`;

          const winners = [];
          const losers = [];
          for (let i = 0; i < 5; i++) {
            const nm = getPlayerNameById(h.slots[i]);
            const d = h.deltas[i] || 0;
            if (d > 0) winners.push(`${nm} (${formatSignedInt(d)})`);
            else if (d < 0) losers.push(`${nm} (${formatSignedInt(d)})`);
          }

          const timeStr = formatShortDateTime(h.ts);
          const outLabel = BRISCOLA_OUTCOME_LABELS[h.outcome] || h.outcome;

          const infoCol = document.createElement("div");
          infoCol.className = "history-hand-info";
          infoCol.innerHTML = `
            <div class="history-hand-top">
              <span class="history-hand-num">#${h.handNumber}</span>
              <span class="history-hand-main">${escapeHtml(callDesc)} • <strong>${escapeHtml(outLabel)}</strong></span>
              ${timeStr ? `<span class="history-hand-time">${escapeHtml(timeStr)}</span>` : ""}
            </div>
            <div class="history-hand-sub pos">Vincono: ${escapeHtml(winners.join(", "))}</div>
            <div class="history-hand-sub neg">Perdono: ${escapeHtml(losers.join(", "))}</div>
          `;

          const actCol = document.createElement("div");
          actCol.className = "history-hand-actions";

          const editBtn = document.createElement("button");
          editBtn.type = "button";
          editBtn.className = "w2k-btn history-icon-btn edit-btn";
          editBtn.title = "Modifica mano";
          editBtn.textContent = "✎";
          editBtn.onclick = () => openEditBriscolaHandDialog(m, h);

          const delBtn = document.createElement("button");
          delBtn.type = "button";
          delBtn.className = "w2k-btn history-icon-btn del-btn";
          delBtn.title = "Cancella mano";
          delBtn.textContent = "✕";
          delBtn.onclick = () => confirmVoidBriscolaHandFromHistory(m, h);

          actCol.append(editBtn, delBtn);
          row.append(infoCol, actCol);
          handsWrap.appendChild(row);
        }

        box.appendChild(handsWrap);
        scrollList.appendChild(box);
      }
    }

    wrap.appendChild(scrollList);
    container.appendChild(wrap);
    return;
  }

  // TUTTE LE PARTITE — CAVALLI
  const sessions = [...appState.history.cavalli].reverse();

  if (sessions.length === 0) {
    const empty = document.createElement("div");
    empty.className = "w2k-box players-empty";
    empty.textContent = "Nessuna corsa di Cavalli registrata finora.";
    scrollList.appendChild(empty);
  } else {
    for (const s of sessions) {
      const box = document.createElement("div");
      box.className = "history-session-card";

      const dateLabel = formatFullDateOnly(s.startedAt) || "";
      const statusTag = s.inProgress
        ? `In corso (${s.hands.length} mani)`
        : `${s.hands.length} mani`;

      const header = document.createElement("div");
      header.className = "history-session-header";
      header.innerHTML = `
        <div>
          <strong>Partita #${s.sessionNumber}</strong>
          ${dateLabel ? `<span class="history-session-date">• ${escapeHtml(dateLabel)}</span>` : ""}
        </div>
        <span class="history-session-badge">${escapeHtml(statusTag)}</span>
      `;
      box.appendChild(header);

      const handsWrap = document.createElement("div");
      handsWrap.className = "history-hands-list";

      for (const h of s.hands) {
        const row = document.createElement("div");
        row.className = "history-hand-row";

        const suitLabel = CAVALLI_SUIT_LABELS[h.winningSuit] || h.winningSuit || "?";
        const winners = [];
        const losers = [];

        const participantIds = Object.keys(h.choices || {}).filter((pid) => h.choices[pid]);
        participantIds.sort((a, b) =>
          getPlayerNameById(a).localeCompare(getPlayerNameById(b), "it", { sensitivity: "base" })
        );

        for (const pid of participantIds) {
          const d = (h.deltas && h.deltas[pid]) || 0;
          const nm = getPlayerNameById(pid);
          if (d > 0) winners.push(`${nm} (${formatEuro(d, true)})`);
          else if (d < 0) losers.push(nm);
        }

        const timeStr = formatShortDateTime(h.ts);

        const infoCol = document.createElement("div");
        infoCol.className = "history-hand-info";

        if (winners.length === 0) {
          infoCol.innerHTML = `
            <div class="history-hand-top">
              <span class="history-hand-num">#${h.handNumber}</span>
              <span class="history-hand-main"><strong>${escapeHtml(suitLabel)}</strong> • Puntata ${formatEuro(h.betCents)}</span>
              ${timeStr ? `<span class="history-hand-time">${escapeHtml(timeStr)}</span>` : ""}
            </div>
            <div class="history-hand-sub">Nessun vincitore (€ 0,00 — ${participantIds.length} gioc.)</div>
          `;
        } else {
          infoCol.innerHTML = `
            <div class="history-hand-top">
              <span class="history-hand-num">#${h.handNumber}</span>
              <span class="history-hand-main"><strong>${escapeHtml(suitLabel)}</strong> • Puntata ${formatEuro(h.betCents)}</span>
              ${timeStr ? `<span class="history-hand-time">${escapeHtml(timeStr)}</span>` : ""}
            </div>
            <div class="history-hand-sub pos">Vincono: ${escapeHtml(winners.join(", "))}</div>
            <div class="history-hand-sub neg">Perdono (${formatEuro(-h.betCents)}): ${escapeHtml(losers.join(", "))}</div>
          `;
        }

        const actCol = document.createElement("div");
        actCol.className = "history-hand-actions";

        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "w2k-btn history-icon-btn edit-btn";
        editBtn.title = "Modifica corsa";
        editBtn.textContent = "✎";
        editBtn.onclick = () => openEditCavalliHandDialog(s, h);

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "w2k-btn history-icon-btn del-btn";
        delBtn.title = "Cancella corsa";
        delBtn.textContent = "✕";
        delBtn.onclick = () => confirmVoidCavalliHandFromHistory(s, h);

        actCol.append(editBtn, delBtn);
        row.append(infoCol, actCol);
        handsWrap.appendChild(row);
      }

      box.appendChild(handsWrap);
      scrollList.appendChild(box);
    }
  }

  wrap.appendChild(scrollList);
  container.appendChild(wrap);
}

/* ==========================================================================
 * LOGICA SPLID
 * ========================================================================== */
function openSplidManualPaymentDialog() {
  const candidateIds = new Set();
  if (splidViewMode === "ultima" && appState.splid.lastSessionId) {
    for (const pid of Object.keys(appState.splid.lastSessionBalances)) {
      candidateIds.add(pid);
    }
  } else {
    for (const pid of Object.keys(appState.splid.historicalBalances)) {
      candidateIds.add(pid);
    }
  }
  for (const p of appState.activePlayers) {
    candidateIds.add(p.id);
  }

  const playersList = [...candidateIds]
    .map((id) => appState.playersById.get(id))
    .filter((p) => p && !p.mergedInto)
    .sort((a, b) => a.name.localeCompare(b.name, "it", { sensitivity: "base" }));

  if (playersList.length < 2) {
    showInfoPopup(
      "Registra pagamento",
      "Servono almeno 2 giocatori per registrare un pagamento."
    );
    return;
  }

  const activeBalances =
    splidViewMode === "ultima"
      ? appState.splid.lastSessionBalances
      : appState.splid.historicalBalances;
  const suggestions = computeGreedySettlements(activeBalances);
  const defaultFromId = suggestions[0] ? suggestions[0].fromId : playersList[0].id;
  const defaultToId = suggestions[0]
    ? suggestions[0].toId
    : playersList.find((p) => p.id !== defaultFromId)?.id || playersList[1].id;
  const defaultAmountStr = suggestions[0]
    ? formatCentsPlainInput(suggestions[0].cents)
    : "";

  closePopup();
  const modeScopeText =
    splidViewMode === "ultima"
      ? "Pagamento sessione corrente/ultima (aggiorna sia Ultima sia Storico):"
      : "Pagamento fuori sessione (aggiorna solo lo Storico):";

  document.getElementById("modal-title").textContent = "Registra pagamento";
  const body = document.getElementById("modal-body");

  const scopeNote = document.createElement("div");
  scopeNote.style.fontSize = "12px";
  scopeNote.style.color = "#444";
  scopeNote.style.marginBottom = "8px";
  scopeNote.textContent = modeScopeText;
  body.appendChild(scopeNote);

  const grpFrom = document.createElement("div");
  grpFrom.className = "modal-field-group";
  grpFrom.innerHTML = `<label class="modal-field-label">Chi paga:</label>`;
  const selFrom = document.createElement("select");
  selFrom.className = "w2k-select";
  selFrom.style.width = "100%";
  for (const p of playersList) {
    const opt = document.createElement("option");
    opt.value = p.id;
    opt.textContent = p.name;
    if (p.id === defaultFromId) opt.selected = true;
    selFrom.appendChild(opt);
  }
  grpFrom.appendChild(selFrom);
  body.appendChild(grpFrom);

  const grpTo = document.createElement("div");
  grpTo.className = "modal-field-group";
  grpTo.innerHTML = `<label class="modal-field-label">Chi riceve:</label>`;
  const selTo = document.createElement("select");
  selTo.className = "w2k-select";
  selTo.style.width = "100%";
  for (const p of playersList) {
    const opt = document.createElement("option");
    opt.value = p.id;
    opt.textContent = p.name;
    if (p.id === defaultToId) opt.selected = true;
    selTo.appendChild(opt);
  }
  grpTo.appendChild(selTo);
  body.appendChild(grpTo);

  const grpAmt = document.createElement("div");
  grpAmt.className = "modal-field-group";
  grpAmt.innerHTML = `<label class="modal-field-label">Importo (€):</label>`;
  const amtInput = document.createElement("input");
  amtInput.type = "text";
  amtInput.inputMode = "decimal";
  amtInput.className = "modal-input";
  amtInput.placeholder = "0,50";
  amtInput.value = defaultAmountStr;
  grpAmt.appendChild(amtInput);
  body.appendChild(grpAmt);

  const errBox = document.createElement("div");
  errBox.className = "modal-error";
  body.appendChild(errBox);

  const trySubmit = async () => {
    const fromId = selFrom.value;
    const toId = selTo.value;
    if (!fromId || !toId || fromId === toId) {
      errBox.textContent = "Chi paga e chi riceve devono essere due giocatori diversi.";
      return;
    }
    const cents = parseBetInputToCents(amtInput.value);
    if (cents === null) {
      errBox.textContent = "Inserisci un importo valido maggiore di 0 (es. 2,50).";
      amtInput.focus();
      return;
    }

    const sessionIdToLog =
      splidViewMode === "ultima" && appState.splid.lastSessionId
        ? appState.splid.lastSessionId
        : null;

    closePopup();
    await appendEvent("SPLID_PAYMENT", {
      sessionId: sessionIdToLog,
      fromId,
      toId,
      cents
    });
    showFlash("Pagamento registrato");
  };

  amtInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      trySubmit();
    }
  });

  const actions = document.getElementById("modal-actions");
  const okBtn = document.createElement("button");
  okBtn.type = "button";
  okBtn.className = "w2k-btn";
  okBtn.textContent = "OK";
  okBtn.onclick = trySubmit;

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "w2k-btn";
  cancelBtn.textContent = "Annulla";
  cancelBtn.onclick = () => closePopup();

  actions.append(okBtn, cancelBtn);
  activeModalCancel = () => closePopup();

  document.getElementById("modal-overlay").classList.remove("hidden");
  setTimeout(() => {
    amtInput.focus();
    amtInput.select();
  }, 30);
}

/* ==========================================================================
 * HELPER INTESTAZIONE UNIFICATA PER I MENU
 * ========================================================================== */
function createMenuHeaderBar(titleText, subtitleText = "", rightElement = null, leftElement = null) {
  const bar = document.createElement("div");
  bar.className = "menu-header-bar";

  const leftSlot = document.createElement("div");
  leftSlot.className = "menu-header-slot-left";
  if (leftElement) leftSlot.appendChild(leftElement);

  const titleWrap = document.createElement("h2");
  titleWrap.className = "menu-header-title";
  titleWrap.textContent = titleText;
  if (subtitleText) {
    const sub = document.createElement("span");
    sub.className = "menu-header-subtitle";
    sub.textContent = subtitleText;
    titleWrap.appendChild(sub);
  }

  const rightSlot = document.createElement("div");
  rightSlot.className = "menu-header-slot-right";
  if (rightElement) rightSlot.appendChild(rightElement);

  bar.append(leftSlot, titleWrap, rightSlot);
  return bar;
}

function createBackToGestioneButton() {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "w2k-btn submenu-back-btn";
  btn.textContent = "‹ Gestione";
  btn.onclick = () => navigateTo("gestione", currentGame);
  return btn;
}

/* ==========================================================================
 * RENDERING BARRE, PARTITA SEMPRE SOTTOSTANTE E TENDA MENU ANIMATA
 * ========================================================================== */
function renderTopAndBottomBars() {
  const btnGiocatori = document.getElementById("nav-giocatori");
  const btnGestione = document.getElementById("nav-gestione");
  const btnOpzioni = document.getElementById("nav-opzioni");
  const btnAction = document.getElementById("nav-action");
  const mainArea = document.getElementById("main-area");

  btnGiocatori.classList.toggle("active-screen", currentScreen === "giocatori");
  btnGestione.classList.toggle(
    "active-screen",
    currentScreen === "gestione" ||
      currentScreen === "statistiche" ||
      currentScreen === "splid" ||
      currentScreen === "storico_partite"
  );
  btnOpzioni.classList.toggle("active-screen", currentScreen === "opzioni");

  applyVisualPrefs(mainArea);

  const isMenuScreen = currentScreen !== "game";
  btnAction.classList.remove("action-start", "action-stop");

  if (isMenuScreen) {
    btnAction.textContent = "Torna alla partita";
  } else {
    const running =
      currentGame === "briscola"
        ? appState.briscola.inProgress
        : appState.cavalli.inProgress;
    if (running) {
      btnAction.textContent = "Termina";
      btnAction.classList.add("action-stop");
    } else {
      btnAction.textContent = "Inizia";
      btnAction.classList.add("action-start");
    }
  }

  document
    .getElementById("tab-briscola")
    .classList.toggle("active", currentGame === "briscola");
  document
    .getElementById("tab-cavalli")
    .classList.toggle("active", currentGame === "cavalli");
}

function renderGiocatoriScreen(container) {
  const wrap = document.createElement("div");
  wrap.className = "menu-screen";
  wrap.style.height = "100%";

  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "w2k-btn players-add-btn";
  addBtn.title = "Aggiungi giocatore";
  addBtn.textContent = "+";
  addBtn.onclick = openAddPlayerDialog;

  wrap.appendChild(createMenuHeaderBar("Anagrafica", "", addBtn));

  const hint = document.createElement("p");
  hint.className = "players-hint";
  hint.textContent =
    selectedPlayerIds.size === 0
      ? "Tieni premuto su un nome per selezionarlo."
      : isAnyGameInProgress()
      ? "Partita/sessione in corso: puoi rinominare, ma non eliminare o fondere."
      : "Tocca altri nomi per aggiungerli o rimuoverli dalla selezione.";
  wrap.appendChild(hint);

  const listBox = document.createElement("div");
  listBox.className = "players-list-box";

  if (appState.activePlayers.length === 0) {
    const empty = document.createElement("div");
    empty.className = "players-empty";
    empty.textContent =
      "Nessun giocatore in anagrafica. Tocca «+» in alto a destra per aggiungerne uno.";
    listBox.appendChild(empty);
  } else {
    for (const p of appState.activePlayers) {
      const row = document.createElement("div");
      const isSelected = selectedPlayerIds.has(p.id);
      row.className = "player-row" + (isSelected ? " selected" : "");

      const nameSpan = document.createElement("span");
      nameSpan.textContent = p.name;
      row.appendChild(nameSpan);

      if (selectedPlayerIds.size > 0) {
        const chk = document.createElement("span");
        chk.className = "player-check";
        chk.textContent = isSelected ? "✓" : "";
        row.appendChild(chk);
      }

      let pressTimer = null;
      let startX = 0;
      let startY = 0;
      let longPressTriggered = false;

      row.addEventListener("contextmenu", (e) => e.preventDefault());

      row.addEventListener("pointerdown", (e) => {
        if (e.button && e.button !== 0) return;
        startX = e.clientX;
        startY = e.clientY;
        longPressTriggered = false;

        if (selectedPlayerIds.size === 0) {
          pressTimer = setTimeout(() => {
            longPressTriggered = true;
            selectedPlayerIds.add(p.id);
            if (navigator.vibrate) navigator.vibrate(25);
            render();
          }, 450);
        }
      });

      row.addEventListener("pointermove", (e) => {
        if (!pressTimer) return;
        if (Math.abs(e.clientX - startX) > 10 || Math.abs(e.clientY - startY) > 10) {
          clearTimeout(pressTimer);
          pressTimer = null;
        }
      });

      const cancelPress = () => {
        if (pressTimer) {
          clearTimeout(pressTimer);
          pressTimer = null;
        }
      };
      row.addEventListener("pointerup", cancelPress);
      row.addEventListener("pointercancel", cancelPress);

      row.addEventListener("click", () => {
        if (longPressTriggered) {
          longPressTriggered = false;
          return;
        }
        if (selectedPlayerIds.size > 0) {
          if (selectedPlayerIds.has(p.id)) {
            selectedPlayerIds.delete(p.id);
          } else {
            selectedPlayerIds.add(p.id);
          }
          render();
        }
      });

      listBox.appendChild(row);
    }
  }

  wrap.appendChild(listBox);

  const count = selectedPlayerIds.size;
  if (count >= 1) {
    const actionsBar = document.createElement("div");
    actionsBar.className = "players-actions-bar";
    const gameActive = isAnyGameInProgress();

    if (count === 1) {
      const btnRename = document.createElement("button");
      btnRename.type = "button";
      btnRename.className = "w2k-btn";
      btnRename.textContent = "Rinomina";
      btnRename.onclick = openRenamePlayerDialog;
      actionsBar.appendChild(btnRename);
    }

    const btnDelete = document.createElement("button");
    btnDelete.type = "button";
    btnDelete.className = "w2k-btn";
    btnDelete.textContent = "Elimina";
    btnDelete.disabled = gameActive;
    btnDelete.onclick = openDeletePlayersFlow;
    actionsBar.appendChild(btnDelete);

    if (count >= 2) {
      const btnMerge = document.createElement("button");
      btnMerge.type = "button";
      btnMerge.className = "w2k-btn";
      btnMerge.textContent = "Fondi";
      btnMerge.disabled = gameActive;
      btnMerge.onclick = openMergePlayersFlow;
      actionsBar.appendChild(btnMerge);
    }

    wrap.appendChild(actionsBar);
  }

  container.appendChild(wrap);
}

/* ==========================================================================
 * SCHERMATE DI GIOCO "BRISCOLA A 5" E "CAVALLI"
 * ========================================================================== */
function renderBriscolaGameScreen(container) {
  const cards = getCardsRenderer();
  const b = appState.briscola;
  const wrap = document.createElement("div");
  wrap.className = "briscola-layout";

  const slotHeaders = b.slots.map((id, idx) =>
    getBriscolaSlotDisplay(id, `Slot ${idx + 1}`)
  );

  const topHalf = document.createElement("div");
  topHalf.className = "briscola-top-half";

  const table = document.createElement("table");
  table.className = "score-table";

  const thead = document.createElement("thead");
  const trHead = document.createElement("tr");
  for (const h of slotHeaders) {
    const th = document.createElement("th");
    if (h.isMorto) th.className = "morto-text";
    th.textContent = h.label;
    trHead.appendChild(th);
  }
  thead.appendChild(trHead);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  if (b.hands.length > 0) {
    b.hands.forEach((hand, rowIdx) => {
      const tr = document.createElement("tr");
      if (rowIdx === b.hands.length - 1) tr.className = "last-hand-row";
      for (let col = 0; col < 5; col++) {
        const td = document.createElement("td");
        td.textContent = formatBriscolaTableScore(hand.totalsAfter[col]);
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    });
  }
  table.appendChild(tbody);
  topHalf.appendChild(table);

  const bottomHalf = document.createElement("div");
  bottomHalf.className = "briscola-bottom-half";

  const promptSpacer = document.createElement("div");
  promptSpacer.className = "briscola-prompt-spacer";
  const promptEl = document.createElement("div");
  promptEl.className = "briscola-prompt-center game-free-text";
  promptEl.textContent = "Chi ha chiamato chi?";
  promptSpacer.appendChild(promptEl);
  bottomHalf.appendChild(promptSpacer);

  const controlsStack = document.createElement("div");
  controlsStack.className = "briscola-controls-stack";

  const cardsRow = document.createElement("div");
  cardsRow.className = "cards-5-row";

  for (let idx = 0; idx < 5; idx++) {
    const info = getBriscolaSlotDisplay(b.slots[idx], `Slot ${idx + 1}`);
    let highlight = "none";
    if (b.inProgress) {
      const isCaller = briscolaSelection.callerSlot === idx;
      const isCalled = briscolaSelection.calledSlot === idx;
      if (isCaller && isCalled) highlight = "both";
      else if (isCaller) highlight = "caller";
      else if (isCalled) highlight = "called";
    }

    const slotDiv = document.createElement("div");
    slotDiv.className =
      "card-slot" + (b.inProgress ? " interactive" : " card-disabled");
    slotDiv.innerHTML = cards.renderCardBackSVG({
      label: info.label,
      isMorto: info.isMorto,
      highlight
    });

    if (b.inProgress) {
      slotDiv.onclick = () => handleBriscolaCardTap(idx);
    }
    cardsRow.appendChild(slotDiv);
  }
  controlsStack.appendChild(cardsRow);

  const annullaRow = document.createElement("div");
  annullaRow.className = "annulla-reserved-row";
  const annullaBtn = document.createElement("button");
  annullaBtn.type = "button";
  const showAnnulla = b.inProgress && briscolaSelection.callerSlot !== null;
  annullaBtn.className = "w2k-btn" + (showAnnulla ? "" : " invisible");
  annullaBtn.textContent = "Annulla";
  annullaBtn.onclick = () => {
    resetBriscolaSelection();
    render();
  };
  annullaRow.appendChild(annullaBtn);
  controlsStack.appendChild(annullaRow);

  const outcomeGrid = document.createElement("div");
  outcomeGrid.className = "outcome-grid";

  const outcomes = [
    { code: "V", label: "Vittoria", cls: "v" },
    { code: "S", label: "Sconfitta", cls: "s" },
    { code: "V120", label: "Vittoria 120-0", cls: "v120" },
    { code: "S120", label: "Sconfitta 120-0", cls: "s120" }
  ];

  for (const o of outcomes) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `outcome-btn ${o.cls}`;
    btn.textContent = o.label;
    btn.disabled = !b.inProgress;
    btn.onclick = () => handleBriscolaOutcomeTap(o.code);
    outcomeGrid.appendChild(btn);
  }
  controlsStack.appendChild(outcomeGrid);
  bottomHalf.appendChild(controlsStack);

  const bottomStrip = document.createElement("div");
  bottomStrip.className = "game-bottom-strip";

  const canUndoBriscola = Boolean(b.currentMatchId) && b.hands.length > 0;
  const undoLastBtn = document.createElement("button");
  undoLastBtn.type = "button";
  undoLastBtn.className = "w2k-btn strip-undo-btn";
  undoLastBtn.textContent = "Annulla ultima mano";
  undoLastBtn.disabled = !canUndoBriscola;
  undoLastBtn.onclick = handleBriscolaUndoLastHand;

  bottomStrip.appendChild(undoLastBtn);

  wrap.append(topHalf, bottomHalf, bottomStrip);
  container.appendChild(wrap);

  requestAnimationFrame(() => {
    topHalf.scrollTop = topHalf.scrollHeight;
  });
}

function renderCavalliGameScreen(container) {
  const cards = getCardsRenderer();
  const c = appState.cavalli;
  sanitizeCavalliHandChoices();

  const wrap = document.createElement("div");
  wrap.className = "cavalli-layout";

  const playersArea = document.createElement("div");
  playersArea.className = "cavalli-players-area";

  const displayPlayerIds = c.currentSessionId ? c.sessionPlayers : c.roster;
  const colorSessionKey = c.currentSessionId || "preview_roster";
  ensureCavalliSquareColors(colorSessionKey, displayPlayerIds);

  const rosterSet = new Set(c.roster);

  if (displayPlayerIds.length === 0) {
    const emptyMsg = document.createElement("div");
    emptyMsg.className = "cavalli-empty-hint game-free-text";
    emptyMsg.textContent = "Aggiungi i giocatori in «Gestione» per iniziare.";
    playersArea.appendChild(emptyMsg);
  } else {
    const grid = document.createElement("div");
    grid.className = "cavalli-squares-grid";

    for (const pid of displayPlayerIds) {
      const pObj = appState.playersById.get(pid);
      if (!pObj) continue;

      const cents = c.currentSessionId ? c.sessionBalances[pid] || 0 : 0;
      const col = cavalliSquareColors[pid] || {
        bodyBg: "#e3ecf8",
        headerBg: "#f2f6fc"
      };
      const exitedMidSession = c.inProgress && !rosterSet.has(pid);

      const tile = document.createElement("div");
      tile.className =
        "cavalli-player-tile" + (exitedMidSession ? " inactive-in-session" : "");
      tile.style.backgroundColor = col.bodyBg;

      const header = document.createElement("div");
      header.className = "cavalli-tile-header";
      header.style.backgroundColor = col.headerBg;
      header.textContent = pObj.name;

      const scoreDiv = document.createElement("div");
      scoreDiv.className =
        "cavalli-tile-score" + (cents > 0 ? " pos" : cents < 0 ? " neg" : "");
      scoreDiv.textContent = formatEuro(cents, cents > 0);

      tile.append(header, scoreDiv);
      grid.appendChild(tile);
    }

    playersArea.appendChild(grid);
  }

  const middleBlock = document.createElement("div");
  middleBlock.className = "cavalli-middle-block";

  const countsBySuit = { coppe: 0, denari: 0, spade: 0, bastoni: 0 };
  let totalPlaying = 0;
  for (const suit of Object.values(cavalliHandUI.choices)) {
    if (countsBySuit[suit] !== undefined) {
      countsBySuit[suit] += 1;
      totalPlaying += 1;
    }
  }

  const row = document.createElement("div");
  row.className = "cavalli-row";

  const horsesGrid = document.createElement("div");
  horsesGrid.className = "horses-4-grid";

  for (const suit of CAVALLI_SUITS) {
    const slot = document.createElement("div");
    const extraCls = !c.inProgress
      ? " card-disabled"
      : cavalliHandUI.phase === "awaiting_winner"
      ? " interactive awaiting-winner"
      : " interactive";
    slot.className = "card-slot" + extraCls;
    slot.innerHTML = cards.renderCavalloCardSVG(suit, {
      countBadge: c.inProgress ? countsBySuit[suit] : 0
    });
    if (c.inProgress) {
      slot.onclick = () => handleCavalliCardTap(suit);
    }
    horsesGrid.appendChild(slot);
  }

  const startCol = document.createElement("div");
  startCol.className = "cavalli-start-col";

  const giocanoLbl = document.createElement("span");
  giocanoLbl.className = "giocano-label game-free-text";
  giocanoLbl.textContent = `Giocano ${c.inProgress ? totalPlaying : 0}`;

  const handStartBtn = document.createElement("button");
  handStartBtn.type = "button";
  handStartBtn.className = "hand-start-btn";
  handStartBtn.textContent = "Inizia";
  handStartBtn.disabled = !c.inProgress || cavalliHandUI.phase === "awaiting_winner";
  handStartBtn.onclick = handleCavalliHandStartBtn;

  startCol.append(giocanoLbl, handStartBtn);
  row.append(horsesGrid, startCol);
  middleBlock.appendChild(row);

  const winnerPrompt = document.createElement("div");
  const showWinnerPrompt = c.inProgress && cavalliHandUI.phase === "awaiting_winner";
  winnerPrompt.className =
    "cavalli-winner-prompt game-free-text" + (showWinnerPrompt ? "" : " hidden-prompt");
  winnerPrompt.textContent = "Selezionare il cavallo vincente";
  middleBlock.appendChild(winnerPrompt);

  const bottomStrip = document.createElement("div");
  bottomStrip.className = "game-bottom-strip";

  const canUndoCavalli =
    Boolean(c.currentSessionId) &&
    ((c.inProgress && cavalliHandUI.phase === "awaiting_winner") || c.hands.length > 0);

  const undoLastBtn = document.createElement("button");
  undoLastBtn.type = "button";
  undoLastBtn.className = "w2k-btn strip-undo-btn";
  undoLastBtn.textContent = "Annulla ultima mano";
  undoLastBtn.disabled = !canUndoCavalli;
  undoLastBtn.onclick = handleCavalliUndoLastHand;

  const betRightGroup = document.createElement("div");
  betRightGroup.className = "bet-right-group";

  const betLabel = document.createElement("span");
  betLabel.textContent = "Valore della giocata";

  const betInput = document.createElement("input");
  betInput.type = "text";
  betInput.inputMode = "decimal";
  betInput.className = "bet-input";
  betInput.value = formatCentsPlainInput(c.betCents);
  betInput.disabled = cavalliHandUI.phase === "awaiting_winner";

  let enterHandled = false;
  betInput.addEventListener("focus", () => {
    enterHandled = false;
    setTimeout(() => betInput.select(), 20);
  });
  betInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      enterHandled = true;
      betInput.blur();
      handleCavalliBetInputCommit(betInput);
    }
  });
  betInput.addEventListener("blur", () => {
    if (enterHandled) {
      enterHandled = false;
      return;
    }
    handleCavalliBetInputCommit(betInput);
  });

  betRightGroup.append(betLabel, betInput);
  bottomStrip.append(undoLastBtn, betRightGroup);

  wrap.append(playersArea, middleBlock, bottomStrip);
  container.appendChild(wrap);
}

/* ==========================================================================
 * MENU "GESTIONE"
 * ========================================================================== */
function renderGestioneScreen(container) {
  const cards = getCardsRenderer();

  if (currentGame === "cavalli") {
    const c = appState.cavalli;
    const wrap = document.createElement("div");
    wrap.className = "menu-screen";
    wrap.style.height = "100%";
    wrap.appendChild(createMenuHeaderBar("Gestione", "Cavalli"));

    const listBox = document.createElement("div");
    listBox.className = "cavalli-roster-box";

    if (c.roster.length === 0) {
      const empty = document.createElement("div");
      empty.className = "players-empty";
      empty.textContent = "Nessun giocatore in lista. Tocca «+» qui sotto per aggiungerli dall'Anagrafica.";
      listBox.appendChild(empty);
    } else {
      for (const pid of c.roster) {
        const pObj = appState.playersById.get(pid);
        if (!pObj) continue;

        const row = document.createElement("div");
        row.className = "roster-row";

        const nameSpan = document.createElement("span");
        nameSpan.textContent = pObj.name;

        const lockedInRunningHand =
          c.inProgress &&
          cavalliHandUI.phase === "awaiting_winner" &&
          Boolean(cavalliHandUI.choices[pid]);

        const remBtn = document.createElement("button");
        remBtn.type = "button";
        remBtn.className = "w2k-btn roster-remove-btn";
        remBtn.disabled = lockedInRunningHand;
        remBtn.innerHTML = `<span class="circle-symbol">−</span>`;
        remBtn.onclick = () => handleCavalliRemoveFromRoster(pid);

        row.append(nameSpan, remBtn);
        listBox.appendChild(row);
      }
    }

    const addRow = document.createElement("div");
    addRow.className = "roster-add-row";
    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "w2k-btn roster-add-btn";
    addBtn.innerHTML = `<span class="circle-symbol">+</span><span>Aggiungi giocatore</span>`;
    addBtn.onclick = openCavalliAddRosterPicker;
    addRow.appendChild(addBtn);
    listBox.appendChild(addRow);

    wrap.appendChild(listBox);

    const btnsCol = document.createElement("div");
    btnsCol.className = "gestione-buttons-bottom";

    const splidBtn = document.createElement("button");
    splidBtn.type = "button";
    splidBtn.className = "w2k-btn";
    splidBtn.textContent = "Splid";
    splidBtn.onclick = () => navigateTo("splid", "cavalli");

    const allMatchesBtn = document.createElement("button");
    allMatchesBtn.type = "button";
    allMatchesBtn.className = "w2k-btn";
    allMatchesBtn.textContent = "Tutte le Partite";
    allMatchesBtn.onclick = () => navigateTo("storico_partite", "cavalli");

    const statsBtn = document.createElement("button");
    statsBtn.type = "button";
    statsBtn.className = "w2k-btn";
    statsBtn.textContent = "Statistiche";
    statsBtn.onclick = () => navigateTo("statistiche", "cavalli");

    btnsCol.append(splidBtn, allMatchesBtn, statsBtn);
    wrap.appendChild(btnsCol);

    container.appendChild(wrap);
    return;
  }

  // GESTIONE BRISCOLA A 5
  const b = appState.briscola;
  const wrap = document.createElement("div");
  wrap.className = "menu-screen";
  wrap.style.height = "100%";

  wrap.appendChild(createMenuHeaderBar("Gestione", "Briscola a 5"));

  const slotsBox = document.createElement("div");
  slotsBox.className = "w2k-box";

  const slotsLabel = document.createElement("p");
  slotsLabel.className = "gestione-cards-label";
  slotsLabel.textContent = "Tocca una carta per scegliere il giocatore dello slot:";
  slotsBox.appendChild(slotsLabel);

  const cardsRow = document.createElement("div");
  cardsRow.className = "cards-5-row";

  for (let idx = 0; idx < 5; idx++) {
    const val = b.slots[idx];
    const info = getBriscolaSlotDisplay(val, "Scegli…");
    const slotDiv = document.createElement("div");
    slotDiv.className = "card-slot interactive" + (info.isEmpty ? " empty-slot" : "");
    slotDiv.innerHTML = cards.renderCardBackSVG({
      label: info.label,
      isMorto: info.isMorto,
      highlight: "none"
    });
    slotDiv.onclick = () => openBriscolaSlotPicker(idx);
    cardsRow.appendChild(slotDiv);
  }
  slotsBox.appendChild(cardsRow);
  wrap.appendChild(slotsBox);

  const targetBox = document.createElement("div");
  targetBox.className = "w2k-box";

  const targetRow = document.createElement("div");
  targetRow.className = "target-score-row";

  const targetLbl = document.createElement("div");
  targetLbl.className = "target-score-label";
  targetLbl.innerHTML = `Punteggio di vittoria<span class="target-score-note">Vale dalla mano successiva</span>`;

  const stepper = document.createElement("div");
  stepper.className = "target-stepper";

  const minusBtn = document.createElement("button");
  minusBtn.type = "button";
  minusBtn.className = "w2k-btn target-step-btn";
  minusBtn.textContent = "−";
  minusBtn.disabled = b.targetScore <= 1;
  minusBtn.onclick = () => updateBriscolaTargetScore(b.targetScore - 1);

  const targetInput = document.createElement("input");
  targetInput.type = "number";
  targetInput.inputMode = "numeric";
  targetInput.min = "1";
  targetInput.step = "1";
  targetInput.className = "target-input";
  targetInput.value = String(b.targetScore);
  targetInput.onchange = () => updateBriscolaTargetScore(targetInput.value);
  targetInput.onblur = () => {
    const v = Math.trunc(Number(targetInput.value));
    if (!Number.isFinite(v) || v < 1) {
      targetInput.value = String(b.targetScore);
    }
  };

  const plusBtn = document.createElement("button");
  plusBtn.type = "button";
  plusBtn.className = "w2k-btn target-step-btn";
  plusBtn.textContent = "+";
  plusBtn.onclick = () => updateBriscolaTargetScore(b.targetScore + 1);

  stepper.append(minusBtn, targetInput, plusBtn);
  targetRow.append(targetLbl, stepper);
  targetBox.appendChild(targetRow);
  wrap.appendChild(targetBox);

  const btnsCol = document.createElement("div");
  btnsCol.className = "gestione-buttons-bottom";

  const allMatchesBtn = document.createElement("button");
  allMatchesBtn.type = "button";
  allMatchesBtn.className = "w2k-btn";
  allMatchesBtn.textContent = "Tutte le Partite";
  allMatchesBtn.onclick = () => navigateTo("storico_partite", currentGame);

  const statsBtn = document.createElement("button");
  statsBtn.type = "button";
  statsBtn.className = "w2k-btn";
  statsBtn.textContent = "Statistiche";
  statsBtn.onclick = () => navigateTo("statistiche", currentGame);

  btnsCol.append(allMatchesBtn, statsBtn);
  wrap.appendChild(btnsCol);

  container.appendChild(wrap);
}

/* ==========================================================================
 * SCHERMATA "STATISTICHE"
 * ========================================================================== */
function renderStatisticheScreen(container) {
  const gameTitle = currentGame === "briscola" ? "Briscola a 5" : "Cavalli";
  const wrap = document.createElement("div");
  wrap.className = "menu-screen";
  wrap.style.height = "100%";

  wrap.appendChild(
    createMenuHeaderBar("Statistiche", gameTitle, null, createBackToGestioneButton())
  );

  if (currentGame === "briscola") {
    const items = [...appState.stats.briscola];

    const sortBar = document.createElement("div");
    sortBar.className = "stats-sort-bar";
    sortBar.innerHTML = `<span>Ordina per:</span>`;

    const sel = document.createElement("select");
    sel.className = "w2k-select";
    const sortOptions = [
      { v: "points_desc", l: "Punti totali (dal più alto)" },
      { v: "matches_won_desc", l: "Partite vinte" },
      { v: "hands_won_desc", l: "Mani vinte" },
      { v: "hands_played_desc", l: "Mani giocate" },
      { v: "name_asc", l: "Nome (A → Z)" }
    ];
    for (const so of sortOptions) {
      const opt = document.createElement("option");
      opt.value = so.v;
      opt.textContent = so.l;
      if (so.v === briscolaStatsSort) opt.selected = true;
      sel.appendChild(opt);
    }
    sel.onchange = () => {
      briscolaStatsSort = sel.value;
      render();
    };
    sortBar.appendChild(sel);
    wrap.appendChild(sortBar);

    items.sort((a, b) => {
      switch (briscolaStatsSort) {
        case "points_desc":
          if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
          break;
        case "matches_won_desc":
          if (b.matchesWon !== a.matchesWon) return b.matchesWon - a.matchesWon;
          if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
          break;
        case "hands_won_desc":
          if (b.handsWon !== a.handsWon) return b.handsWon - a.handsWon;
          break;
        case "hands_played_desc":
          if (b.handsPlayed !== a.handsPlayed) return b.handsPlayed - a.handsPlayed;
          break;
      }
      return a.name.localeCompare(b.name, "it", { sensitivity: "base" });
    });

    const scrollList = document.createElement("div");
    scrollList.className = "stats-cards-scroll";

    if (items.length === 0) {
      const empty = document.createElement("div");
      empty.className = "w2k-box players-empty";
      empty.textContent = "Nessuna mano di Briscola a 5 giocata finora.";
      scrollList.appendChild(empty);
    } else {
      for (const st of items) {
        const card = document.createElement("div");
        card.className = "stat-player-card";

        const badgeCls = st.totalPoints > 0 ? "pos" : st.totalPoints < 0 ? "neg" : "";

        card.innerHTML = `
          <div class="stat-card-header">
            <span class="stat-player-name">${escapeHtml(st.name)}</span>
            <span class="stat-player-badge ${badgeCls}">${formatSignedInt(st.totalPoints)} pt</span>
          </div>
          <div class="stat-summary-strip">
            <div class="stat-summary-cell">
              <span class="stat-summary-lbl">Punti tot.</span>
              <span class="stat-summary-val">${formatSignedInt(st.totalPoints)}</span>
            </div>
            <div class="stat-summary-cell">
              <span class="stat-summary-lbl">Partite (V / G)</span>
              <span class="stat-summary-val">${st.matchesWon} / ${st.matchesPlayed}</span>
            </div>
            <div class="stat-summary-cell">
              <span class="stat-summary-lbl">Mani (V / G)</span>
              <span class="stat-summary-val">${st.handsWon} / ${st.handsPlayed}</span>
            </div>
          </div>
          <table class="stat-roles-table">
            <thead>
              <tr>
                <th>Ruolo</th>
                <th>Mani G</th>
                <th>Mani V</th>
                <th>Punti</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Chiamante</td>
                <td>${st.roles.caller.played}</td>
                <td>${st.roles.caller.won}</td>
                <td><strong>${formatSignedInt(st.roles.caller.points)}</strong></td>
              </tr>
              <tr>
                <td>Chiamato</td>
                <td>${st.roles.called.played}</td>
                <td>${st.roles.called.won}</td>
                <td><strong>${formatSignedInt(st.roles.called.points)}</strong></td>
              </tr>
              <tr>
                <td>Popolo</td>
                <td>${st.roles.popolo.played}</td>
                <td>${st.roles.popolo.won}</td>
                <td><strong>${formatSignedInt(st.roles.popolo.points)}</strong></td>
              </tr>
            </tbody>
          </table>
        `;
        scrollList.appendChild(card);
      }
    }

    wrap.appendChild(scrollList);
    container.appendChild(wrap);
    return;
  }

  // STATISTICHE CAVALLI
  const items = [...appState.stats.cavalli];

  const sortBar = document.createElement("div");
  sortBar.className = "stats-sort-bar";
  sortBar.innerHTML = `<span>Ordina per:</span>`;

  const sel = document.createElement("select");
  sel.className = "w2k-select";
  const sortOptions = [
    { v: "euros_desc", l: "Euro totali (dal più alto)" },
    { v: "hands_won_desc", l: "Mani vinte" },
    { v: "hands_played_desc", l: "Mani giocate" },
    { v: "name_asc", l: "Nome (A → Z)" }
  ];
  for (const so of sortOptions) {
    const opt = document.createElement("option");
    opt.value = so.v;
    opt.textContent = so.l;
    if (so.v === cavalliStatsSort) opt.selected = true;
    sel.appendChild(opt);
  }
  sel.onchange = () => {
    cavalliStatsSort = sel.value;
    render();
  };
  sortBar.appendChild(sel);
  wrap.appendChild(sortBar);

  items.sort((a, b) => {
    switch (cavalliStatsSort) {
      case "euros_desc":
        if (b.totalCents !== a.totalCents) return b.totalCents - a.totalCents;
        break;
      case "hands_won_desc":
        if (b.handsWon !== a.handsWon) return b.handsWon - a.handsWon;
        if (b.totalCents !== a.totalCents) return b.totalCents - a.totalCents;
        break;
      case "hands_played_desc":
        if (b.handsPlayed !== a.handsPlayed) return b.handsPlayed - a.handsPlayed;
        break;
    }
    return a.name.localeCompare(b.name, "it", { sensitivity: "base" });
  });

  const scrollList = document.createElement("div");
  scrollList.className = "stats-cards-scroll";

  if (items.length === 0) {
    const empty = document.createElement("div");
    empty.className = "w2k-box players-empty";
    empty.textContent = "Nessuna corsa di Cavalli giocata finora.";
    scrollList.appendChild(empty);
  } else {
    for (const st of items) {
      const card = document.createElement("div");
      card.className = "stat-player-card";
      const badgeCls = st.totalCents > 0 ? "pos" : st.totalCents < 0 ? "neg" : "";

      card.innerHTML = `
        <div class="stat-card-header">
          <span class="stat-player-name">${escapeHtml(st.name)}</span>
          <span class="stat-player-badge ${badgeCls}">${formatEuro(st.totalCents, st.totalCents > 0)}</span>
        </div>
        <div class="stat-summary-strip">
          <div class="stat-summary-cell">
            <span class="stat-summary-lbl">Mani giocate</span>
            <span class="stat-summary-val">${st.handsPlayed}</span>
          </div>
          <div class="stat-summary-cell">
            <span class="stat-summary-lbl">Mani vinte</span>
            <span class="stat-summary-val">${st.handsWon}</span>
          </div>
          <div class="stat-summary-cell">
            <span class="stat-summary-lbl">Euro totali</span>
            <span class="stat-summary-val ${badgeCls}">${formatEuro(st.totalCents, st.totalCents > 0)}</span>
          </div>
        </div>
      `;
      scrollList.appendChild(card);
    }
  }

  wrap.appendChild(scrollList);
  container.appendChild(wrap);
}

/* ==========================================================================
 * MENU "OPZIONI"
 * ========================================================================== */
function buildGameBackgroundBox(gameKey, sectionLabel) {
  const pref = gamePrefs[gameKey];
  const bgBox = document.createElement("div");
  bgBox.className = "w2k-box";

  const bgTitle = document.createElement("h3");
  bgTitle.className = "section-title";
  bgTitle.textContent = sectionLabel;
  bgBox.appendChild(bgTitle);

  const swatchesGrid = document.createElement("div");
  swatchesGrid.className = "bg-swatches-grid";

  for (const pat of BG_PATTERNS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "bg-swatch-btn" + (pref.bgId === pat.id ? " selected" : "");
    btn.innerHTML = `
      <div class="bg-swatch-preview ${pat.cssClass}"></div>
      <span class="bg-swatch-name">${escapeHtml(pat.label)}</span>
    `;
    btn.onclick = async () => {
      pref.bgId = pat.id;
      await saveLocalGamePref(gameKey);
      render();
    };
    swatchesGrid.appendChild(btn);
  }
  bgBox.appendChild(swatchesGrid);

  const photoRow = document.createElement("div");
  photoRow.className = "photo-actions-row";

  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = "image/*";
  fileInput.style.display = "none";

  fileInput.onchange = async () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    try {
      const resizedDataUrl = await resizeImageFileToDataUrl(file, 1080, 0.8);
      pref.customPhoto = resizedDataUrl;
      pref.bgId = "custom";
      await saveLocalGamePref(gameKey);
      showFlash("Foto sfondo salvata");
      render();
    } catch (err) {
      showInfoPopup("Errore immagine", err.message || "Impossibile caricare la foto selezionata.");
    }
  };

  if (pref.customPhoto) {
    const thumb = document.createElement("div");
    thumb.className = "photo-thumb-chip";
    thumb.style.backgroundImage = `url("${pref.customPhoto}")`;
    thumb.style.opacity = pref.bgId === "custom" ? "1" : "0.55";
    thumb.title = "Usa foto salvata";
    thumb.onclick = async () => {
      pref.bgId = "custom";
      await saveLocalGamePref(gameKey);
      render();
    };
    photoRow.appendChild(thumb);
  }

  const pickPhotoBtn = document.createElement("button");
  pickPhotoBtn.type = "button";
  pickPhotoBtn.className = "w2k-btn";
  pickPhotoBtn.textContent = pref.customPhoto ? "Cambia foto galleria…" : "Foto dalla galleria…";
  pickPhotoBtn.onclick = () => fileInput.click();
  photoRow.appendChild(pickPhotoBtn);

  if (pref.customPhoto) {
    const delPhotoBtn = document.createElement("button");
    delPhotoBtn.type = "button";
    delPhotoBtn.className = "w2k-btn";
    delPhotoBtn.style.flex = "0 0 auto";
    delPhotoBtn.textContent = "Rimuovi";
    delPhotoBtn.onclick = async () => {
      pref.customPhoto = null;
      if (pref.bgId === "custom") pref.bgId = "grigio";
      await saveLocalGamePref(gameKey);
      render();
    };
    photoRow.appendChild(delPhotoBtn);
  }

  bgBox.append(fileInput, photoRow);
  return bgBox;
}

let isUpdatingApp = false;

async function handleManualAppUpdate() {
  if (isUpdatingApp) return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    showInfoPopup("Nessuna connessione", "Collegati a internet per scaricare l'ultima versione dell'app.");
    return;
  }

  isUpdatingApp = true;
  render();

  try {
    // 1. Disinstalla tutti i Service Worker registrati
    if ("serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      for (const r of regs) {
        await r.unregister();
      }
    }

    // 2. Svuota tutte le CacheStorage dei file statici (NON tocca IndexedDB!)
    if ("caches" in window) {
      const keys = await caches.keys();
      for (const k of keys) {
        await caches.delete(k);
      }
    }

    // 3. Genera un nuovo codice univoco per forzare index.html a caricare JS e CSS nuovi
    const newBust = String(Date.now());
    localStorage.setItem("segnapunti_asset_bust", newBust);

    // 4. Riscarica forzatamente dal server i file principali sovrascrivendo la cache HTTP del browser
    const filesToRefresh = [
      "./",
      "./index.html",
      "./style.css",
      "./cards.js",
      "./app.js",
      "./sw.js",
      `./style.css?b=${newBust}`,
      `./cards.js?b=${newBust}`,
      `./app.js?b=${newBust}`
    ];
    await Promise.allSettled(
      filesToRefresh.map((u) => fetch(u, { cache: "reload" }))
    );
  } catch (err) {
    console.warn("Aggiornamento manuale:", err);
  }

  // 5. Ricarica la pagina pulita
  window.location.replace(window.location.pathname + "?upd=" + Date.now());
}

function renderOpzioniScreen(container) {
  const wrap = document.createElement("div");
  wrap.className = "menu-screen";
  wrap.style.height = "100%";

  wrap.appendChild(createMenuHeaderBar("Opzioni"));

  wrap.appendChild(buildGameBackgroundBox("briscola", "Sfondo tavolo - Briscola a 5"));
  wrap.appendChild(buildGameBackgroundBox("cavalli", "Sfondo tavolo - Cavalli"));

  const negFmtBox = document.createElement("div");
  negFmtBox.className = "w2k-box";

  const negFmtTitle = document.createElement("h3");
  negFmtTitle.className = "section-title";
  negFmtTitle.textContent = "Numeri negativi - Briscola a 5";
  negFmtBox.appendChild(negFmtTitle);

  const negFmtGrid = document.createElement("div");
  negFmtGrid.className = "font-options-list";

  const negFmtOptions = [
    { id: "arabic", label: "Arabi (-1, -4, -6)" },
    { id: "roman", label: "Romani (I, IIII, VI)" }
  ];

  const curNegFmt = gamePrefs.briscola.negFormat || "arabic";
  for (const opt of negFmtOptions) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "font-opt-btn" + (curNegFmt === opt.id ? " selected" : "");
    btn.textContent = opt.label;
    btn.onclick = async () => {
      gamePrefs.briscola.negFormat = opt.id;
      await saveLocalGamePref("briscola");
      render();
    };
    negFmtGrid.appendChild(btn);
  }
  negFmtBox.appendChild(negFmtGrid);
  wrap.appendChild(negFmtBox);

  const fontBox = document.createElement("div");
  fontBox.className = "w2k-box";

  const fontTitle = document.createElement("h3");
  fontTitle.className = "section-title";
  fontTitle.textContent = "Carattere (Font) dell'app";
  fontBox.appendChild(fontTitle);

  const fontGrid = document.createElement("div");
  fontGrid.className = "font-options-list";

  for (const f of FONT_OPTIONS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "font-opt-btn" + (gamePrefs.appFontId === f.id ? " selected" : "");
    btn.style.fontFamily = f.cssVar;
    btn.textContent = f.label;
    btn.onclick = async () => {
      await saveGlobalFontPref(f.id);
      render();
    };
    fontGrid.appendChild(btn);
  }
  fontBox.appendChild(fontGrid);
  wrap.appendChild(fontBox);

  const bottomBlock = document.createElement("div");
  bottomBlock.className = "opzioni-bottom-block";

  const syncBtn = document.createElement("button");
  syncBtn.type = "button";
  syncBtn.className = "w2k-btn sync-btn-main";
  syncBtn.disabled = isSyncing || isUpdatingApp;
  syncBtn.textContent = isSyncing ? "Sincronizzazione in corso…" : "Sincronizza";
  syncBtn.onclick = handleSyncButtonTap;

  const updateAppBtn = document.createElement("button");
  updateAppBtn.type = "button";
  updateAppBtn.className = "w2k-btn";
  updateAppBtn.style.width = "100%";
  updateAppBtn.style.fontWeight = "700";
  updateAppBtn.disabled = isUpdatingApp || isSyncing;
  updateAppBtn.textContent = isUpdatingApp ? "Aggiornamento in corso…" : "Aggiorna App";
  updateAppBtn.onclick = handleManualAppUpdate;

  const ver = document.createElement("div");
  ver.className = "version-note";
  ver.textContent = `v${APP_VERSION} • Eventi: ${eventLog.length}`;

  bottomBlock.append(syncBtn, updateAppBtn, ver);
  wrap.appendChild(bottomBlock);

  container.appendChild(wrap);
}

/* ==========================================================================
 * SCHERMATA "SPLID" COMPLETA
 * ========================================================================== */
function renderSplidScreen(container) {
  const wrap = document.createElement("div");
  wrap.className = "menu-screen";
  wrap.style.height = "100%";

  const modeToggleBtn = document.createElement("button");
  modeToggleBtn.type = "button";
  modeToggleBtn.className = "w2k-btn splid-mode-btn";
  modeToggleBtn.textContent = splidViewMode === "ultima" ? "Storico" : "Ultima";
  modeToggleBtn.onclick = () => {
    splidViewMode = splidViewMode === "ultima" ? "storico" : "ultima";
    splidShowProposals = false;
    render();
  };

  const subtitle =
    splidViewMode === "ultima"
      ? appState.cavalli.inProgress
        ? "Ultima sessione (in corso)"
        : "Ultima sessione"
      : "Storico complessivo";

  wrap.appendChild(
    createMenuHeaderBar(
      "Splid",
      subtitle,
      modeToggleBtn,
      createBackToGestioneButton()
    )
  );

  const balancesMap =
    splidViewMode === "ultima"
      ? appState.splid.lastSessionBalances
      : appState.splid.historicalBalances;

  const entries = Object.entries(balancesMap || {})
    .map(([pid, cents]) => ({
      player: appState.playersById.get(pid),
      cents: Math.trunc(Number(cents) || 0)
    }))
    .filter((x) => x.player && !x.player.mergedInto)
    .sort((a, b) => a.player.name.localeCompare(b.player.name, "it", { sensitivity: "base" }));

  const scrollArea = document.createElement("div");
  scrollArea.className = "splid-scroll-area";

  const balBox = document.createElement("div");
  balBox.className = "splid-balances-box";

  if (entries.length === 0) {
    const empty = document.createElement("div");
    empty.className = "players-empty";
    empty.textContent =
      splidViewMode === "ultima"
        ? "Nessuna sessione di Cavalli registrata finora."
        : "Nessun movimento storico registrato finora.";
    balBox.appendChild(empty);
  } else {
    for (const item of entries) {
      const row = document.createElement("div");
      row.className = "splid-balance-row";
      const cls =
        item.cents > 0
          ? "splid-balance-pos"
          : item.cents < 0
          ? "splid-balance-neg"
          : "splid-balance-zero";
      row.innerHTML = `
        <span>${escapeHtml(item.player.name)}</span>
        <span class="${cls}">${formatEuro(item.cents, item.cents > 0)}</span>
      `;
      balBox.appendChild(row);
    }
  }
  scrollArea.appendChild(balBox);

  const actionsRow = document.createElement("div");
  actionsRow.className = "splid-actions-row";

  const splitBtn = document.createElement("button");
  splitBtn.type = "button";
  splitBtn.className = "w2k-btn";
  splitBtn.textContent = splidShowProposals ? "Nascondi spartizione" : "Spartisci bottino";
  splitBtn.onclick = () => {
    splidShowProposals = !splidShowProposals;
    render();
  };

  const regPayBtn = document.createElement("button");
  regPayBtn.type = "button";
  regPayBtn.className = "w2k-btn";
  regPayBtn.textContent = "Registra pagamento";
  regPayBtn.onclick = openSplidManualPaymentDialog;

  actionsRow.append(splitBtn, regPayBtn);
  scrollArea.appendChild(actionsRow);

  if (splidShowProposals) {
    const propBox = document.createElement("div");
    propBox.className = "w2k-box";

    const propTitle = document.createElement("h3");
    propTitle.className = "section-title";
    propTitle.textContent = "Pagamenti consigliati per pareggiare";
    propBox.appendChild(propTitle);

    const proposals = computeGreedySettlements(balancesMap);
    if (proposals.length === 0) {
      const allEven = document.createElement("div");
      allEven.style.fontSize = "13px";
      allEven.style.color = "#1f7a1f";
      allEven.style.fontWeight = "700";
      allEven.textContent = "Tutti i conti sono già in pareggio (€ 0,00).";
      propBox.appendChild(allEven);
    } else {
      for (const tr of proposals) {
        const fromP = appState.playersById.get(tr.fromId);
        const toP = appState.playersById.get(tr.toId);
        if (!fromP || !toP) continue;

        const card = document.createElement("div");
        card.className = "splid-item-card";

        const info = document.createElement("div");
        info.className = "splid-item-info";
        info.innerHTML = `<strong>${escapeHtml(fromP.name)}</strong> → <strong>${escapeHtml(toP.name)}</strong><span class="splid-item-sub">${formatEuro(tr.cents)}</span>`;

        const payBtn = document.createElement("button");
        payBtn.type = "button";
        payBtn.className = "w2k-btn splid-item-btn paid-btn";
        payBtn.textContent = "Segna come pagato";
        payBtn.onclick = async () => {
          const sessionIdToLog =
            splidViewMode === "ultima" && appState.splid.lastSessionId
              ? appState.splid.lastSessionId
              : null;
          await appendEvent("SPLID_PAYMENT", {
            sessionId: sessionIdToLog,
            fromId: tr.fromId,
            toId: tr.toId,
            cents: tr.cents
          });
          showFlash("Pagamento segnato");
        };

        card.append(info, payBtn);
        propBox.appendChild(card);
      }
    }

    scrollArea.appendChild(propBox);
  }

  const visiblePayments = (appState.splid.payments || [])
    .filter((p) => {
      if (splidViewMode === "ultima") {
        return Boolean(appState.splid.lastSessionId) && p.sessionId === appState.splid.lastSessionId;
      }
      return true;
    })
    .slice()
    .reverse();

  const payListBox = document.createElement("div");
  payListBox.className = "w2k-box";

  const payListTitle = document.createElement("h3");
  payListTitle.className = "section-title";
  payListTitle.textContent =
    splidViewMode === "ultima"
      ? "Pagamenti registrati (ultima sessione)"
      : "Pagamenti registrati (storico)";
  payListBox.appendChild(payListTitle);

  if (visiblePayments.length === 0) {
    const noPay = document.createElement("div");
    noPay.style.fontSize = "12.5px";
    noPay.style.color = "#555";
    noPay.textContent = "Nessun pagamento registrato.";
    payListBox.appendChild(noPay);
  } else {
    for (const pay of visiblePayments) {
      const fromP = appState.playersById.get(pay.fromId);
      const toP = appState.playersById.get(pay.toId);
      const fromName = fromP ? fromP.name : pay.fromId;
      const toName = toP ? toP.name : pay.toId;
      const when = formatShortDateTime(pay.ts);
      const scopeTag =
        splidViewMode === "storico"
          ? pay.sessionId
            ? " • da sessione"
            : " • fuori sessione"
          : "";

      const card = document.createElement("div");
      card.className = "splid-item-card";

      const info = document.createElement("div");
      info.className = "splid-item-info";
      info.innerHTML = `${escapeHtml(fromName)} → ${escapeHtml(toName)}: <strong>${formatEuro(pay.cents)}</strong><span class="splid-item-sub">${escapeHtml(when + scopeTag)}</span>`;

      const voidBtn = document.createElement("button");
      voidBtn.type = "button";
      voidBtn.className = "w2k-btn splid-item-btn void-btn";
      voidBtn.textContent = "Annulla";
      voidBtn.onclick = () => {
        showConfirmPopup(
          "Annulla pagamento",
          `Annullare il pagamento di ${formatEuro(pay.cents)} da ${fromName} a ${toName}?`,
          async () => {
            await appendEvent("SPLID_PAYMENT_VOID", {
              targetEventId: pay.eventId
            });
            showFlash("Pagamento annullato");
          }
        );
      };

      card.append(info, voidBtn);
      payListBox.appendChild(card);
    }
  }

  scrollArea.appendChild(payListBox);
  wrap.appendChild(scrollArea);
  container.appendChild(wrap);
}

/* ==========================================================================
 * RENDER PRINCIPALE: TAVOLO SEMPRE VIVO SOTTO + TENDA MENU ANIMATA SOPRA
 * ========================================================================== */
function render() {
  if (!appState) return;
  renderTopAndBottomBars();

  const main = document.getElementById("main-area");
  main.innerHTML = "";
  if (currentGame === "briscola") {
    renderBriscolaGameScreen(main);
  } else {
    renderCavalliGameScreen(main);
  }

  updateCurtainGeometry();

  const curtain = document.getElementById("menu-curtain");
  if (!curtain) return;

  if (currentScreen === "game") {
    curtain.classList.remove("open");
    curtain.setAttribute("aria-hidden", "true");
    return;
  }

  curtain.innerHTML = "";
  curtain.classList.remove(
    "tint-giocatori",
    "tint-gestione",
    "tint-opzioni",
    "reach-full",
    "reach-partial"
  );

  if (currentScreen === "giocatori") {
    curtain.classList.add("tint-giocatori", "reach-full");
    renderGiocatoriScreen(curtain);
  } else if (currentScreen === "opzioni") {
    curtain.classList.add("tint-opzioni", "reach-full");
    renderOpzioniScreen(curtain);
  } else if (currentScreen === "gestione") {
    curtain.classList.add("tint-gestione", "reach-partial");
    renderGestioneScreen(curtain);
  } else if (currentScreen === "statistiche") {
    curtain.classList.add("tint-gestione", "reach-partial");
    renderStatisticheScreen(curtain);
  } else if (currentScreen === "storico_partite") {
    curtain.classList.add("tint-gestione", "reach-partial");
    renderTutteLePartiteScreen(curtain);
  } else if (currentScreen === "splid") {
    curtain.classList.add("tint-gestione", "reach-partial");
    renderSplidScreen(curtain);
  }

  curtain.setAttribute("aria-hidden", "false");
  void curtain.offsetHeight;
  curtain.classList.add("open");
}

/* ==========================================================================
 * EVENTI BARRE FISSE E AVVIO APPLICAZIONE
 * ========================================================================== */
function bindNavigationEvents() {
  const cards = getCardsRenderer();
  document.getElementById("art-briscola").innerHTML = cards.renderBriscolaFanSVG();
  document.getElementById("art-cavalli").innerHTML = cards.renderGallopingHorseSVG();

  document.getElementById("nav-giocatori").onclick = () => navigateTo("giocatori", currentGame);
  document.getElementById("nav-gestione").onclick = () => navigateTo("gestione", currentGame);
  document.getElementById("nav-opzioni").onclick = () => navigateTo("opzioni", currentGame);

  document.getElementById("nav-action").onclick = () => {
    if (currentScreen !== "game") {
      navigateTo("game", currentGame);
      return;
    }
    if (currentGame === "briscola") {
      handleBriscolaStartOrStop();
    } else {
      handleCavalliStartOrStop();
    }
  };

  const onSelectGameTab = (targetGame) => {
    if (currentScreen === "splid") {
      navigateTo("game", targetGame);
    } else if (
      currentScreen === "gestione" ||
      currentScreen === "statistiche" ||
      currentScreen === "storico_partite"
    ) {
      navigateTo(currentScreen, targetGame);
    } else {
      navigateTo("game", targetGame);
    }
  };

  document.getElementById("tab-briscola").onclick = () => onSelectGameTab("briscola");
  document.getElementById("tab-cavalli").onclick = () => onSelectGameTab("cavalli");

  document.addEventListener(
    "dblclick",
    (e) => {
      e.preventDefault();
    },
    { passive: false }
  );
}

async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.register("./sw.js", {
      updateViaCache: "none"
    });
    reg.update();

    let refreshing = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });
  } catch (err) {
    console.warn("Registrazione Service Worker non riuscita:", err);
  }
}

async function initApp() {
  try {
    if (window.location.search.includes("upd=") && window.history.replaceState) {
      window.history.replaceState(null, "", window.location.pathname);
    }
    bindNavigationEvents();

    if (navigator.storage && navigator.storage.persist) {
      try {
        storagePersisted = await navigator.storage.persist();
      } catch (_) {}
    }

    try {
      dbInstance = await openDatabase();
      await loadLocalGamePrefs();

      let savedDevId = await idbGet("meta", "deviceId");
      if (!savedDevId) {
        savedDevId = localStorage.getItem("segnapunti_device_id") || `dev_${randomToken(8)}`;
        localStorage.setItem("segnapunti_device_id", savedDevId);
        await idbPut("meta", "deviceId", savedDevId);
      }
      deviceId = savedDevId;

      const savedSeq = await idbGet("meta", "localSeq");
      localSeq = Number(savedSeq) || 0;

      eventLog = await idbGetAll("events");
      eventLog.sort(compareEvents);
      if (eventLog.length > 0) {
        const maxOwnSeq = eventLog
          .filter((e) => e.dev === deviceId)
          .reduce((acc, e) => Math.max(acc, Number(e.seq) || 0), 0);
        if (maxOwnSeq > localSeq) localSeq = maxOwnSeq;
      }
    } catch (dbErr) {
      console.warn("IndexedDB non disponibile, avvio in memoria:", dbErr);
      deviceId = `dev_${randomToken(8)}`;
      eventLog = [];
    }

    appState = rebuildState(eventLog);
    armBackGuard();
    render();
    requestAnimationFrame(updateCurtainGeometry);
    registerServiceWorker();
  } catch (fatalErr) {
    const main = document.getElementById("main-area");
    if (main) {
      main.innerHTML = `<div style="padding:14px;color:#b00000;font-size:13px;">
        <strong>Errore di avvio:</strong><br>${escapeHtml(fatalErr && fatalErr.message ? fatalErr.message : String(fatalErr))}
      </div>`;
    }
  }
}

initApp();