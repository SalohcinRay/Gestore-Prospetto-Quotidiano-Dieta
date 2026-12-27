(function () {
  "use strict";

  const { STORAGE_KEYS, GOOGLE_SCOPE } = window.GPQD_CONFIG;

  let tokenClient = null;
  let initializedForClientId = "";
  let onAuthChangeCallback = null;
  let onSessionExpiredCallback = null;
  let pendingResolve = null;
  let pendingReject = null;

  function getSavedClientId() {
    return (localStorage.getItem(STORAGE_KEYS.CLIENT_ID) || "").trim();
  }

  function getStoredToken() {
    const token = localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN) || "";
    const expiresAt = Number(localStorage.getItem(STORAGE_KEYS.TOKEN_EXPIRES_AT) || "0");
    if (!token || !expiresAt) return null;
    // Margine di sicurezza di 60 secondi prima della scadenza reale
    if (Date.now() >= expiresAt - 60000) {
      return { token, expired: true };
    }
    return { token, expired: false };
  }

  function clearStoredToken() {
    localStorage.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
    localStorage.removeItem(STORAGE_KEYS.TOKEN_EXPIRES_AT);
  }

  function isAuthenticated() {
    const info = getStoredToken();
    return Boolean(info && !info.expired);
  }

  function isSessionExpired() {
    const info = getStoredToken();
    return Boolean(info && info.expired);
  }

  function ensureClientInitialized() {
    const clientId = getSavedClientId();
    if (!clientId) {
      throw new Error("Inserisci prima il Google OAuth Client ID nelle Impostazioni.");
    }
    if (!window.google || !window.google.accounts || !window.google.accounts.oauth2) {
      throw new Error("Libreria Google Identity Services non ancora caricata. Riprova tra un attimo.");
    }
    if (!tokenClient || initializedForClientId !== clientId) {
      tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: GOOGLE_SCOPE,
        callback: (response) => {
          if (response && response.error) {
            const err = new Error(response.error_description || response.error);
            if (pendingReject) pendingReject(err);
            pendingResolve = null;
            pendingReject = null;
            return;
          }
          if (response && response.access_token) {
            const expiresInSec = Number(response.expires_in || 3599);
            const expiresAt = Date.now() + expiresInSec * 1000;
            localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, response.access_token);
            localStorage.setItem(STORAGE_KEYS.TOKEN_EXPIRES_AT, String(expiresAt));
            if (onAuthChangeCallback) onAuthChangeCallback(true);
            if (pendingResolve) pendingResolve(response.access_token);
          }
          pendingResolve = null;
          pendingReject = null;
        },
        error_callback: (err) => {
          const message = (err && err.message) || "Accesso Google annullato o bloccato.";
          if (pendingReject) pendingReject(new Error(message));
          pendingResolve = null;
          pendingReject = null;
        }
      });
      initializedForClientId = clientId;
    }
  }

  function login(options = {}) {
    return new Promise((resolve, reject) => {
      try {
        ensureClientInitialized();
      } catch (err) {
        reject(err);
        return;
      }
      pendingResolve = resolve;
      pendingReject = reject;
      tokenClient.requestAccessToken({
        prompt: options.prompt !== undefined ? options.prompt : ""
      });
    });
  }

  function logout() {
    const info = getStoredToken();
    clearStoredToken();
    if (info && info.token && window.google && window.google.accounts && window.google.accounts.oauth2) {
      try {
        window.google.accounts.oauth2.revoke(info.token, () => {});
      } catch (_) {
        // Ignora errori di revoca su token già scaduto
      }
    }
    if (onAuthChangeCallback) onAuthChangeCallback(false);
  }

  function handleSessionExpired() {
    clearStoredToken();
    if (onAuthChangeCallback) onAuthChangeCallback(false);
    if (onSessionExpiredCallback) onSessionExpiredCallback();
  }

  async function authorizedFetch(url, options = {}) {
    const info = getStoredToken();
    if (!info) {
      throw new Error("Non sei connesso con Google.");
    }
    if (info.expired) {
      handleSessionExpired();
      throw new Error("Sessione Google scaduta. Ricollegati per continuare.");
    }

    const headers = new Headers(options.headers || {});
    headers.set("Authorization", "Bearer " + info.token);

    const response = await fetch(url, { ...options, headers });
    if (response.status === 401) {
      handleSessionExpired();
      throw new Error("Sessione Google scaduta (401). Ricollegati per continuare.");
    }
    return response;
  }

  function init(callbacks = {}) {
    onAuthChangeCallback = callbacks.onAuthChange || null;
    onSessionExpiredCallback = callbacks.onSessionExpired || null;
  }

  let silentRenewInFlight = false;

  async function trySilentRenew() {
    if (silentRenewInFlight) return false;
    const clientId = localStorage.getItem(STORAGE_KEYS.CLIENT_ID);
    if (!clientId) return false;

    silentRenewInFlight = true;
    try {
      await login({ prompt: "" });
      return true;
    } catch (_) {
      return false;
    } finally {
      silentRenewInFlight = false;
    }
  }

  function isExpiringSoon(marginMs = 5 * 60 * 1000) {
    const exp = Number(localStorage.getItem(STORAGE_KEYS.TOKEN_EXPIRES_AT) || 0);
    if (!exp) return false;
    return Date.now() >= exp - marginMs;
  }

  window.GPQD_AUTH = {
    init,
    login,
    logout,
    isAuthenticated,
    isSessionExpired,
    authorizedFetch,
    handleSessionExpired,
    trySilentRenew,
    isExpiringSoon
  };
})();