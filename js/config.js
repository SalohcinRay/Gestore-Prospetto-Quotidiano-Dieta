(function () {
  "use strict";

  const STORAGE_PREFIX = "gpqd_";

  const STORAGE_KEYS = {
    CLIENT_ID: STORAGE_PREFIX + "client_id",
    SHEET_ID: STORAGE_PREFIX + "sheet_id",
    ACCESS_TOKEN: STORAGE_PREFIX + "access_token",
    TOKEN_EXPIRES_AT: STORAGE_PREFIX + "token_expires_at",
    ACTIVE_TAB: STORAGE_PREFIX + "active_tab"
  };

  // Scope Google Sheets (necessario ora in lettura e nelle prossime tappe per le scritture autorizzate)
  const GOOGLE_SCOPE = "https://www.googleapis.com/auth/spreadsheets";

  // Pattern rigoroso per i fogli mensili: Nov26, Dic26, Gen27, Feb27, ecc. (esclude Set-Ott26)
  const MONTHLY_SHEET_REGEX = /^(Gen|Feb|Mar|Apr|Mag|Giu|Lug|Ago|Set|Ott|Nov|Dic)\d{2}$/;

  function extractSpreadsheetId(rawInput) {
    if (!rawInput) return "";
    const trimmed = rawInput.trim();
    const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    if (match && match[1]) {
      return match[1];
    }
    return trimmed;
  }

  window.GPQD_CONFIG = {
    APP_PATH: "/Gestore-Prospetto-Quotidiano-Dieta/",
    STORAGE_PREFIX,
    STORAGE_KEYS,
    GOOGLE_SCOPE,
    MONTHLY_SHEET_REGEX,
    extractSpreadsheetId
  };
})();