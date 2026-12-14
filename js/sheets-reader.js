(function () {
  "use strict";

  const { STORAGE_KEYS, MONTHLY_SHEET_REGEX } = window.GPQD_CONFIG;
  const { authorizedFetch } = window.GPQD_AUTH;

  function getSheetId() {
    return (localStorage.getItem(STORAGE_KEYS.SHEET_ID) || "").trim();
  }

  async function apiGet(pathAndQuery) {
    const sheetId = getSheetId();
    if (!sheetId) {
      throw new Error("ID del foglio Google non configurato nelle Impostazioni.");
    }
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}${pathAndQuery}`;
    const res = await authorizedFetch(url, { method: "GET" });
    if (!res.ok) {
      let detail = `Errore HTTP ${res.status}`;
      try {
        const errJson = await res.json();
        if (errJson && errJson.error && errJson.error.message) {
          detail = errJson.error.message;
        }
      } catch (_) {}
      throw new Error(detail);
    }
    return res.json();
  }

  async function inspectSpreadsheet() {
    const meta = await apiGet("?fields=properties.title,sheets.properties(sheetId,title,index)");
    const title = meta.properties ? meta.properties.title : "Senza titolo";
    const allSheets = (meta.sheets || []).map((s) => s.properties.title);

    const hasNutrienti = allSheets.includes("Nutrienti");
    const hasRisultati = allSheets.includes("Risultati");
    const monthlySheets = allSheets.filter((name) => MONTHLY_SHEET_REGEX.test(name));

    let alimentiCount = 0;
    if (hasNutrienti) {
      const nutData = await apiGet("/values/Nutrienti!A3:A300?majorDimension=COLUMNS");
      const colA = (nutData.values && nutData.values[0]) || [];
      alimentiCount = colA.filter((v) => String(v || "").trim() !== "").length;
    }

    return {
      title,
      allSheets,
      hasNutrienti,
      hasRisultati,
      monthlySheets,
      alimentiCount
    };
  }

  window.GPQD_READER = {
    getSheetId,
    apiGet,
    inspectSpreadsheet
  };
})();