(function () {
  "use strict";

  const { STORAGE_KEYS, extractSpreadsheetId } = window.GPQD_CONFIG;
  const auth = window.GPQD_AUTH;
  const reader = window.GPQD_READER;
  const uiRisultati = window.GPQD_UI_RISULTATI;
  const uiSimulazione = window.GPQD_UI_SIMULAZIONE;
  const uiPasto = window.GPQD_UI_PASTO;
  const uiAlimento = window.GPQD_UI_ALIMENTO;

  let flashTimer = null;

  function showFlash(message) {
    const el = document.getElementById("flash-msg");
    if (!el) return;
    el.textContent = message;
    el.classList.add("visible");
    if (flashTimer) clearTimeout(flashTimer);
    flashTimer = setTimeout(() => {
      el.classList.remove("visible");
    }, 2400);
  }

  function switchTab(tabName) {
    document.querySelectorAll(".menu-btn").forEach((btn) => {
      btn.classList.toggle("active-screen", btn.dataset.tab === tabName);
    });
    document.querySelectorAll(".tab-view").forEach((view) => {
      view.classList.toggle("active", view.id === "view-" + tabName);
    });
    localStorage.setItem(STORAGE_KEYS.ACTIVE_TAB, tabName);

    if (auth.isAuthenticated() && reader.getSheetId()) {
      if (tabName === "risultati" && !uiRisultati.hasData()) {
        uiRisultati.refresh(null);
      } else if (tabName === "simulazione" && !uiSimulazione.hasFoods()) {
        uiSimulazione.refreshFoods(null);
      } else if (tabName === "pasto" && !uiPasto.hasFoods()) {
        uiPasto.refreshFoods(null);
      }
    }
  }

  function updateAuthUI() {
    const badge = document.getElementById("auth-status-badge");
    const modalState = document.getElementById("modal-auth-state");
    const btnLogin = document.getElementById("btn-google-login");
    const btnLogout = document.getElementById("btn-google-logout");
    const btnTestRead = document.getElementById("btn-test-read");
    const banner = document.getElementById("session-banner");
    const bannerText = document.getElementById("session-banner-text");
    const statusSheet = document.getElementById("status-bar-sheet");

    const sheetId = reader.getSheetId();
    const connected = auth.isAuthenticated();
    const expired = auth.isSessionExpired();

    if (connected) {
      badge.textContent = "Connesso";
      badge.className = "status-pill online";
      modalState.textContent = "Connesso";
      btnLogin.textContent = "Cambia / Rinnova";
      btnLogout.disabled = false;
      btnTestRead.disabled = !sheetId;
      banner.classList.add("hidden");
    } else if (expired) {
      badge.textContent = "Scaduto";
      badge.className = "status-pill expired";
      modalState.textContent = "Sessione scaduta";
      btnLogin.textContent = "Ricollega Google";
      btnLogout.disabled = false;
      btnTestRead.disabled = true;
      bannerText.textContent = "Sessione Google scaduta. Ricollegati.";
      banner.classList.remove("hidden");
    } else {
      badge.textContent = "Disconnesso";
      badge.className = "status-pill offline";
      modalState.textContent = "Non connesso";
      btnLogin.textContent = "Accedi con Google";
      btnLogout.disabled = true;
      btnTestRead.disabled = true;
      banner.classList.add("hidden");
    }

    if (sheetId) {
      const shortId =
        sheetId.length > 14
          ? sheetId.slice(0, 6) + "..." + sheetId.slice(-6)
          : sheetId;
      statusSheet.textContent = "Foglio: " + shortId;
    } else {
      statusSheet.textContent = "Foglio: non impostato";
    }
  }

  function openSettingsModal() {
    const modal = document.getElementById("settings-modal");
    const inputClient = document.getElementById("input-client-id");
    const inputSheet = document.getElementById("input-sheet-id");
    const errBox = document.getElementById("settings-error");

    inputClient.value = localStorage.getItem(STORAGE_KEYS.CLIENT_ID) || "";
    inputSheet.value = localStorage.getItem(STORAGE_KEYS.SHEET_ID) || "";
    errBox.textContent = "";
    updateAuthUI();
    modal.classList.remove("hidden");
  }

  function closeSettingsModal() {
    document.getElementById("settings-modal").classList.add("hidden");
  }

  function saveSettings() {
    const inputClient = document.getElementById("input-client-id");
    const inputSheet = document.getElementById("input-sheet-id");
    const errBox = document.getElementById("settings-error");

    const clientId = inputClient.value.trim();
    const sheetId = extractSpreadsheetId(inputSheet.value);

    if (clientId && !clientId.endsWith(".apps.googleusercontent.com")) {
      errBox.textContent =
        "Il Client ID dovrebbe terminare con .apps.googleusercontent.com";
      return false;
    }

    localStorage.setItem(STORAGE_KEYS.CLIENT_ID, clientId);
    localStorage.setItem(STORAGE_KEYS.SHEET_ID, sheetId);
    inputSheet.value = sheetId;
    errBox.textContent = "";
    updateAuthUI();
    showFlash("Impostazioni salvate");
    return true;
  }

  function appendDiagRow(container, label, value) {
    const row = document.createElement("div");
    row.className = "diag-row";
    const strong = document.createElement("strong");
    strong.textContent = label + " ";
    row.appendChild(strong);
    row.appendChild(document.createTextNode(value));
    container.appendChild(row);
  }

  async function runReadDiagnostics() {
    const diagBox = document.getElementById("read-diagnostics");
    const statusSheet = document.getElementById("status-bar-sheet");
    diagBox.textContent = "Lettura metadati dal foglio in corso...";

    try {
      const info = await reader.inspectSpreadsheet();
      statusSheet.textContent = "Foglio: " + info.title;

      const nutText = info.hasNutrienti
        ? "OK (" + info.alimentiCount + " alimenti)"
        : "Mancante";
      const risText = info.hasRisultati ? "OK" : "Mancante";
      const monthsText = info.monthlySheets.length
        ? info.monthlySheets.join(", ")
        : "Nessuno";

      diagBox.textContent = "";
      appendDiagRow(diagBox, "Titolo foglio:", info.title);
      appendDiagRow(diagBox, "Foglio Nutrienti:", nutText);
      appendDiagRow(diagBox, "Foglio Risultati:", risText);
      appendDiagRow(diagBox, "Fogli mensili rilevati:", monthsText);

      showFlash("Lettura completata");
    } catch (err) {
      diagBox.textContent = "";
      const errSpan = document.createElement("span");
      errSpan.style.color = "#c40000";
      errSpan.style.fontWeight = "700";
      errSpan.textContent = "Errore: " + err.message;
      diagBox.appendChild(errSpan);
      updateAuthUI();
    }
  }

  function registerServiceWorker() {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("./sw.js", { scope: "/Gestore-Prospetto-Quotidiano-Dieta/" })
        .catch(() => {});
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    registerServiceWorker();

    uiRisultati.init({ showFlash });
	uiSimulazione.init({
      showFlash,
      onMealsImported: () => {
        uiRisultati.clearCache();
      }
    });
    uiPasto.init({
      showFlash,
      onMealSaved: () => {
        uiRisultati.clearCache();
      }
    });
    uiAlimento.init({
      showFlash,
      onFoodSaved: () => {
        uiPasto.refreshFoods(null);
        uiSimulazione.refreshFoods(null);
      }
    });

    auth.init({
      onAuthChange: () => {
        updateAuthUI();
      },
      onSessionExpired: () => {
        updateAuthUI();
        showFlash("Sessione Google scaduta");
      }
    });

    document.querySelectorAll(".menu-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    const savedTab = localStorage.getItem(STORAGE_KEYS.ACTIVE_TAB);
    if (savedTab && document.getElementById("view-" + savedTab)) {
      switchTab(savedTab);
    }

    document
      .getElementById("btn-open-settings")
      .addEventListener("click", openSettingsModal);
    document
      .getElementById("btn-settings-close")
      .addEventListener("click", closeSettingsModal);
    document
      .getElementById("btn-settings-save")
      .addEventListener("click", () => {
        if (saveSettings()) closeSettingsModal();
      });

    document
      .getElementById("btn-google-login")
      .addEventListener("click", async () => {
        const errBox = document.getElementById("settings-error");
        errBox.textContent = "";
        if (!saveSettings()) return;
        try {
          await auth.login({ prompt: "consent" });
          showFlash("Accesso Google effettuato");
          closeSettingsModal();
          if (reader.getSheetId()) {
            runReadDiagnostics();
            uiRisultati.refresh(null);
            uiSimulazione.refreshFoods(null);
            uiPasto.refreshFoods(null);
          }
        } catch (err) {
          errBox.textContent = err.message;
        }
      });

    document
      .getElementById("btn-google-logout")
      .addEventListener("click", () => {
        auth.logout();
        uiRisultati.clearCache();
        uiSimulazione.clearCatalog();
        uiPasto.clearCatalog();
        document.getElementById("read-diagnostics").textContent =
          "Disconnesso. Accedi di nuovo dalle Impostazioni per leggere il foglio.";
        showFlash("Disconnesso");
      });

    document
      .getElementById("btn-banner-reconnect")
      .addEventListener("click", async () => {
        try {
          await auth.login({ prompt: "" });
          showFlash("Sessione rinnovata");
          if (reader.getSheetId()) {
            runReadDiagnostics();
            uiRisultati.refresh(null);
            uiSimulazione.refreshFoods(null);
            uiPasto.refreshFoods(null);
          }
        } catch (err) {
          openSettingsModal();
          document.getElementById("settings-error").textContent = err.message;
        }
      });

    document
      .getElementById("btn-test-read")
      .addEventListener("click", runReadDiagnostics);

    setInterval(async () => {
      if (auth.isSessionExpired() || (auth.isAuthenticated() && auth.isExpiringSoon())) {
        const renewed = await auth.trySilentRenew();
        if (renewed) {
          updateAuthUI();
        } else if (auth.isSessionExpired()) {
          updateAuthUI();
        }
      }
    }, 30000);

    document.addEventListener("visibilitychange", async () => {
      if (document.visibilityState === "visible") {
        if (auth.isSessionExpired() || (auth.isAuthenticated() && auth.isExpiringSoon())) {
          const renewed = await auth.trySilentRenew();
          updateAuthUI();
          if (renewed && reader.getSheetId()) {
            uiPasto.refreshDayOverview();
          }
        }
      }
    });

    updateAuthUI();
    if (auth.isAuthenticated() && reader.getSheetId()) {
      runReadDiagnostics();
      const active = localStorage.getItem(STORAGE_KEYS.ACTIVE_TAB);
      if (active === "risultati") {
        uiRisultati.refresh(null);
      } else if (active === "simulazione") {
        uiSimulazione.refreshFoods(null);
      } else {
        uiPasto.refreshFoods(null);
        uiPasto.refreshDayOverview();
      }
    } else if (auth.isSessionExpired()) {
      auth.trySilentRenew().then((renewed) => {
        updateAuthUI();
        if (renewed && reader.getSheetId()) {
          runReadDiagnostics();
          uiPasto.refreshFoods(null);
          uiPasto.refreshDayOverview();
        }
      });
    }
  });
})();