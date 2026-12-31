(function () {
  "use strict";

  const { STORAGE_KEYS, MONTHLY_SHEET_REGEX } = window.GPQD_CONFIG;
  const { authorizedFetch } = window.GPQD_AUTH;
  const { apiGet } = window.GPQD_READER;

  const ALLOWED_MEAL_TYPES = ["Clz", "Prz", "Cen", "Ser", "Out", "Acd"];
  const ALLOWED_BG_VALUES = ["S\u00ec", "No"];

  let writeInProgress = false;

  function getSheetId() {
    return (localStorage.getItem(STORAGE_KEYS.SHEET_ID) || "").trim();
  }

  function parseDecimalNumber(raw) {
    if (typeof raw === "number") {
      return Number.isFinite(raw) ? raw : NaN;
    }
    const str = String(raw === null || raw === undefined ? "" : raw).trim();
    if (!str) return NaN;
    // Accetta decimali con la virgola (es. 12,5) o con il punto (es. 12.5)
    const normalized = str.replace(/\s+/g, "").replace(",", ".");
    if (!/^-?\d+(\.\d+)?$/.test(normalized)) return NaN;
    const num = Number(normalized);
    return Number.isFinite(num) ? num : NaN;
  }

  function colIndexToLetter(zeroBasedIdx) {
    let n = zeroBasedIdx + 1;
    let out = "";
    while (n > 0) {
      const rem = (n - 1) % 26;
      out = String.fromCharCode(65 + rem) + out;
      n = Math.floor((n - 1) / 26);
    }
    return out;
  }

  function validateAuthorizedRange(sheetName, a1Range) {
    // 1. Nutrienti!A{r}:K{r} con 3 <= r <= 300
    if (sheetName === "Nutrienti") {
      const m = a1Range.match(/^A(\d+):K(\d+)$/);
      if (!m || m[1] !== m[2]) {
        throw new Error("Intervallo non autorizzato su Nutrienti: " + a1Range);
      }
      const row = Number(m[1]);
      if (row < 3 || row > 300) {
        throw new Error("Riga non autorizzata su Nutrienti (ammesso 3-300): " + row);
      }
      return true;
    }

    // 2. Risultati!BG{r} con r >= 2
    if (sheetName === "Risultati") {
      const m = a1Range.match(/^BG(\d+)$/);
      if (!m) {
        throw new Error("Intervallo non autorizzato su Risultati: " + a1Range);
      }
      const row = Number(m[1]);
      if (row < 2) {
        throw new Error("Riga non autorizzata su Risultati: " + row);
      }
      return true;
    }

    // 3. Foglio mensile!{colStart}{r-1}:{colEnd}{r+1} con col in B..Z
    if (MONTHLY_SHEET_REGEX.test(sheetName)) {
      const m = a1Range.match(/^([B-Z])(\d+):([B-Z])(\d+)$/);
      if (!m || m[1].charCodeAt(0) > m[3].charCodeAt(0)) {
        throw new Error("Intervallo non autorizzato su " + sheetName + ": " + a1Range);
      }
      const rStart = Number(m[2]);
      const rEnd = Number(m[4]);
      if (rStart < 3 || rEnd !== rStart + 2) {
        throw new Error("Blocco righe non autorizzato su " + sheetName + ": " + a1Range);
      }
      return true;
    }

    throw new Error("Foglio non autorizzato alla scrittura: " + sheetName);
  }

  async function authorizedPutValues(sheetName, a1Range, valuesMatrix) {
    validateAuthorizedRange(sheetName, a1Range);

    if (writeInProgress) {
      throw new Error("Salvataggio gia in corso. Attendi il completamento.");
    }

    const sheetId = getSheetId();
    if (!sheetId) {
      throw new Error("ID del foglio Google non configurato.");
    }

    writeInProgress = true;
    try {
      const fullRange = sheetName + "!" + a1Range;
      const url =
        "https://sheets.googleapis.com/v4/spreadsheets/" +
        encodeURIComponent(sheetId) +
        "/values/" +
        encodeURIComponent(fullRange) +
        "?valueInputOption=RAW";

      const res = await authorizedFetch(url, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          range: fullRange,
          majorDimension: "ROWS",
          values: valuesMatrix
        })
      });

      if (!res.ok) {
        let detail = "Errore HTTP " + res.status;
        try {
          const errJson = await res.json();
          if (errJson && errJson.error && errJson.error.message) {
            detail = errJson.error.message;
          }
        } catch (_) {}
        throw new Error(detail);
      }

      return await res.json();
    } finally {
      writeInProgress = false;
    }
  }

  // (a) Pre-check + Scrittura Pasto su foglio mensile
  async function writeMeal(params) {
    const sheetName = String(params.sheetName || "").trim();
    const dateRow = Number(params.dateRow);
    const colLetter = String(params.colLetter || "").trim().toUpperCase();
    const mealType = String(params.mealType || "").trim();
    const foodName = String(params.foodName || "").trim();
    const quantity = parseDecimalNumber(params.quantity);

    if (!MONTHLY_SHEET_REGEX.test(sheetName)) {
      throw new Error("Foglio mensile non valido: " + sheetName);
    }
    if (!Number.isInteger(dateRow) || dateRow < 4) {
      throw new Error("Riga data non valida: " + dateRow);
    }
    if (!/^[B-Z]$/.test(colLetter)) {
      throw new Error("Colonna non valida (ammesso B-Z): " + colLetter);
    }
    if (!ALLOWED_MEAL_TYPES.includes(mealType)) {
      throw new Error("Tipologia pasto non valida: " + mealType);
    }
    if (!foodName) {
      throw new Error("Nome alimento mancante.");
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new Error("Quantita non valida.");
    }

    // Rilettura obbligatoria di controllo prima di scrivere
    const checkRange =
      encodeURIComponent(sheetName + "!" + colLetter + (dateRow - 1) + ":" + colLetter + dateRow);
    const checkRes = await apiGet("/values/" + checkRange + "?valueRenderOption=FORMATTED_VALUE");
    const checkRows = checkRes.values || [];
    const curType = checkRows[0] && checkRows[0][0] ? String(checkRows[0][0]).trim() : "";
    const curFood = checkRows[1] && checkRows[1][0] ? String(checkRows[1][0]).trim() : "";

    if (curType !== "" || curFood !== "") {
      throw new Error(
        "La colonna " +
          colLetter +
          " non e piu libera (contiene gia dati). Ricarica e riprova."
      );
    }

    const a1Range = colLetter + (dateRow - 1) + ":" + colLetter + (dateRow + 1);
    const valuesMatrix = [[mealType], [foodName], [quantity]];

    return authorizedPutValues(sheetName, a1Range, valuesMatrix);
  }

  // (a-bis) Pre-check + Scrittura multipla pasti da Simulazione
  async function writeMealsBatch(params) {
    const sheetName = String(params.sheetName || "").trim();
    const dateRow = Number(params.dateRow);
    const mealType = String(params.mealType || "").trim();
    const items = Array.isArray(params.items) ? params.items : [];
    const targetCols = Array.isArray(params.targetCols) ? params.targetCols : [];

    if (!MONTHLY_SHEET_REGEX.test(sheetName)) {
      throw new Error("Foglio mensile non valido: " + sheetName);
    }
    if (!Number.isInteger(dateRow) || dateRow < 4) {
      throw new Error("Riga data non valida: " + dateRow);
    }
    if (!ALLOWED_MEAL_TYPES.includes(mealType)) {
      throw new Error("Tipologia pasto non valida: " + mealType);
    }
    if (!items.length || items.length !== targetCols.length) {
      throw new Error("Elenco alimenti o colonne di destinazione non validi.");
    }

    const parsedItems = [];
    for (let i = 0; i < items.length; i++) {
      const col = String(targetCols[i] || "").trim().toUpperCase();
      const nome = String(items[i].nome || "").trim();
      const qty = parseDecimalNumber(items[i].qty);
      if (!/^[B-Z]$/.test(col)) {
        throw new Error("Colonna non valida (ammesso B-Z): " + col);
      }
      if (!nome || !Number.isFinite(qty) || qty <= 0) {
        throw new Error("Alimento o quantit\u00e0 non validi nella riga " + (i + 1) + ".");
      }
      parsedItems.push({ col, nome, qty });
    }

    // Rilettura obbligatoria di B..Z sulle righe r-1 e r per verificare che le colonne siano ancora libere
    const checkRange = encodeURIComponent(sheetName + "!B" + (dateRow - 1) + ":Z" + dateRow);
    const checkRes = await apiGet("/values/" + checkRange + "?valueRenderOption=FORMATTED_VALUE");
    const checkRows = checkRes.values || [];
    const typesRow = checkRows[0] || [];
    const foodsRow = checkRows[1] || [];

    for (let i = 0; i < parsedItems.length; i++) {
      const idx = parsedItems[i].col.charCodeAt(0) - 66;
      const curT = typesRow[idx] !== undefined ? String(typesRow[idx]).trim() : "";
      const curF = foodsRow[idx] !== undefined ? String(foodsRow[idx]).trim() : "";
      if (curT !== "" || curF !== "") {
        throw new Error(
          "La colonna " + parsedItems[i].col + " non \u00e8 pi\u00f9 libera. Ricarica e riprova."
        );
      }
    }

    // Verifica se le colonne sono contigue: in tal caso scrive tutto con 1 sola PUT
    let contiguous = true;
    for (let i = 1; i < parsedItems.length; i++) {
      if (parsedItems[i].col.charCodeAt(0) !== parsedItems[i - 1].col.charCodeAt(0) + 1) {
        contiguous = false;
        break;
      }
    }

    if (contiguous) {
      const firstCol = parsedItems[0].col;
      const lastCol = parsedItems[parsedItems.length - 1].col;
      const a1Range = firstCol + (dateRow - 1) + ":" + lastCol + (dateRow + 1);
      const rowTypes = parsedItems.map(() => mealType);
      const rowNames = parsedItems.map((it) => it.nome);
      const rowQtys = parsedItems.map((it) => it.qty);
      return authorizedPutValues(sheetName, a1Range, [rowTypes, rowNames, rowQtys]);
    }

    // Altrimenti scrive colonna per colonna
    let lastRes = null;
    for (let i = 0; i < parsedItems.length; i++) {
      const it = parsedItems[i];
      const a1Range = it.col + (dateRow - 1) + ":" + it.col + (dateRow + 1);
      lastRes = await authorizedPutValues(sheetName, a1Range, [
        [mealType],
        [it.nome],
        [it.qty]
      ]);
    }
    return lastRes;
  }

  // (a-ter) Modifica di un pasto esistente nella sua colonna esatta (B-Z)
  async function updateMealCell(params) {
    const sheetName = String(params.sheetName || "").trim();
    const dateRow = Number(params.dateRow);
    const colLetter = String(params.colLetter || "").trim().toUpperCase();
    const mealType = String(params.mealType || "").trim();
    const foodName = String(params.foodName || "").trim();
    const qtyNum = parseDecimalNumber(params.quantity);

    if (!MONTHLY_SHEET_REGEX.test(sheetName)) {
      throw new Error("Foglio mensile non valido: " + sheetName);
    }
    if (!Number.isInteger(dateRow) || dateRow < 4) {
      throw new Error("Riga data non valida: " + dateRow);
    }
    if (!/^[B-Z]$/.test(colLetter)) {
      throw new Error("Colonna non valida (ammesso B-Z): " + colLetter);
    }
    if (!ALLOWED_MEAL_TYPES.includes(mealType)) {
      throw new Error("Tipologia pasto non valida: " + mealType);
    }
    if (!foodName) {
      throw new Error("Alimento mancante.");
    }
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      throw new Error("Quantit\u00e0 non valida.");
    }

    const a1Range = colLetter + (dateRow - 1) + ":" + colLetter + (dateRow + 1);
    return authorizedPutValues(sheetName, a1Range, [[mealType], [foodName], [qtyNum]]);
  }

  // (a-quater) Eliminazione di un pasto esistente (svuota le 3 celle r-1:r+1)
  async function deleteMealCell(params) {
    const sheetName = String(params.sheetName || "").trim();
    const dateRow = Number(params.dateRow);
    const colLetter = String(params.colLetter || "").trim().toUpperCase();

    if (!MONTHLY_SHEET_REGEX.test(sheetName)) {
      throw new Error("Foglio mensile non valido: " + sheetName);
    }
    if (!Number.isInteger(dateRow) || dateRow < 4) {
      throw new Error("Riga data non valida: " + dateRow);
    }
    if (!/^[B-Z]$/.test(colLetter)) {
      throw new Error("Colonna non valida (ammesso B-Z): " + colLetter);
    }

    const a1Range = colLetter + (dateRow - 1) + ":" + colLetter + (dateRow + 1);
    return authorizedPutValues(sheetName, a1Range, [[""], [""], [""]]);
  }

  // (b) Controllo preliminare per nuovo alimento in Nutrienti (A3:K300)
  async function prepareNutrientWrite(foodName) {
    const cleanName = String(foodName || "").trim();
    if (!cleanName) {
      throw new Error("Inserisci il nome dell'alimento.");
    }

    const res = await apiGet("/values/Nutrienti!A3:K300?valueRenderOption=FORMATTED_VALUE");
    const rows = res.values || [];
    const targetLower = cleanName.toLowerCase();

    let firstEmptyRow = -1;

    for (let i = 0; i < 298; i++) {
      const sheetRow = i + 3;
      const row = rows[i] || [];
      const colA = row[0] !== undefined ? String(row[0]).trim() : "";

      if (colA && colA.toLowerCase() === targetLower) {
        return {
          duplicate: true,
          duplicateRow: sheetRow,
          isFull: false,
          targetRow: -1
        };
      }

      const isRowEmpty = row.every((cell) => String(cell === undefined || cell === null ? "" : cell).trim() === "");
      if (isRowEmpty && firstEmptyRow === -1) {
        firstEmptyRow = sheetRow;
      }
    }

    if (firstEmptyRow === -1) {
      return {
        duplicate: false,
        duplicateRow: -1,
        isFull: true,
        targetRow: -1
      };
    }

    return {
      duplicate: false,
      duplicateRow: -1,
      isFull: false,
      targetRow: firstEmptyRow
    };
  }

  // (b) Rilettura + Scrittura Nuovo Alimento su Nutrienti!A{r}:K{r}
  async function writeNutrient(params) {
    const targetRow = Number(params.targetRow);
    const nome = String(params.nome || "").trim();

    if (!Number.isInteger(targetRow) || targetRow < 3 || targetRow > 300) {
      throw new Error("Riga non valida su Nutrienti (ammesso 3-300): " + targetRow);
    }
    if (!nome) {
      throw new Error("Nome alimento mancante.");
    }

    const energia = parseDecimalNumber(params.energia);
    const grassi = parseDecimalNumber(params.grassi);
    const saturi = parseDecimalNumber(params.saturi);
    const carboidrati = parseDecimalNumber(params.carboidrati);
    const zuccheri = parseDecimalNumber(params.zuccheri);
    const fibre = parseDecimalNumber(params.fibre);
    const proteine = parseDecimalNumber(params.proteine);
    const sale = parseDecimalNumber(params.sale);

    const nums = [energia, grassi, saturi, carboidrati, zuccheri, fibre, proteine, sale];
    if (nums.some((n) => !Number.isFinite(n) || n < 0)) {
      throw new Error("Uno o piu valori nutrizionali non sono numeri validi (>= 0).");
    }

    let quantitaTipica = "";
    if (String(params.quantitaTipica || "").trim() !== "") {
      const q = parseDecimalNumber(params.quantitaTipica);
      if (!Number.isFinite(q) || q < 0) {
        throw new Error("Quantita tipica non valida.");
      }
      quantitaTipica = q;
    }

    const nota = String(params.nota || "").trim();

    // Rilettura obbligatoria prima di scrivere
    const check = await prepareNutrientWrite(nome);
    if (check.duplicate) {
      throw new Error("Esiste gia un alimento chiamato '" + nome + "' (riga " + check.duplicateRow + ").");
    }
    if (check.isFull || check.targetRow !== targetRow) {
      throw new Error("La riga " + targetRow + " non e piu libera. Riprova.");
    }

    const a1Range = "A" + targetRow + ":K" + targetRow;
    const rowValues = [
      nome,
      energia,
      grassi,
      saturi,
      carboidrati,
      zuccheri,
      fibre,
      proteine,
      sale,
      quantitaTipica,
      nota
    ];

    return authorizedPutValues("Nutrienti", a1Range, [rowValues]);
  }

  // (b-bis) Aggiornamento diretto di una riga memorizzata su Nutrienti!A{r}:K{r}
  // NON cerca per descrizione: usa rigorosamente targetRow memorizzato al Cerca
  async function updateNutrientRow(params) {
    const targetRow = Number(params.targetRow);
    const nome = String(params.nome || "").trim();

    if (!Number.isInteger(targetRow) || targetRow < 3 || targetRow > 300) {
      throw new Error("Riga non valida su Nutrienti (ammesso 3-300): " + targetRow);
    }
    if (!nome) {
      throw new Error("Descrizione alimento mancante.");
    }

    const energia = parseDecimalNumber(params.energia);
    const grassi = parseDecimalNumber(params.grassi);
    const saturi = parseDecimalNumber(params.saturi);
    const carboidrati = parseDecimalNumber(params.carboidrati);
    const zuccheri = parseDecimalNumber(params.zuccheri);
    const fibre = parseDecimalNumber(params.fibre);
    const proteine = parseDecimalNumber(params.proteine);
    const sale = parseDecimalNumber(params.sale);

    const nums = [energia, grassi, saturi, carboidrati, zuccheri, fibre, proteine, sale];
    if (nums.some((n) => !Number.isFinite(n) || n < 0)) {
      throw new Error("Uno o piu valori nutrizionali non sono numeri validi (>= 0).");
    }

    let quantitaTipica = "";
    if (String(params.quantitaTipica || "").trim() !== "") {
      const q = parseDecimalNumber(params.quantitaTipica);
      if (!Number.isFinite(q) || q < 0) {
        throw new Error("Quantita tipica non valida.");
      }
      quantitaTipica = q;
    }

    const nota = String(params.nota || "").trim();

    // Rilettura obbligatoria della riga target prima di scrivere
    const a1Range = "A" + targetRow + ":K" + targetRow;
    const checkRes = await apiGet(
      "/values/" + encodeURIComponent("Nutrienti!" + a1Range) + "?valueRenderOption=FORMATTED_VALUE"
    );
    const checkRow = (checkRes.values && checkRes.values[0]) || [];
    const currentName = checkRow[0] !== undefined ? String(checkRow[0]).trim() : "";
    if (!currentName) {
      throw new Error(
        "La riga " + targetRow + " risulta vuota sul foglio: aggiornamento annullato per sicurezza."
      );
    }

    const rowValues = [
      nome,
      energia,
      grassi,
      saturi,
      carboidrati,
      zuccheri,
      fibre,
      proteine,
      sale,
      quantitaTipica,
      nota
    ];

    return authorizedPutValues("Nutrienti", a1Range, [rowValues]);
  }

  // (c) Rilettura + Scrittura colonna BG (Attivita Fisica: solo "Sì" o "No") su Risultati
  async function writeAttivitaFisica(params) {
    const sheetRow = Number(params.sheetRow);
    const value = String(params.value || "").trim();
    const expectedDateRaw = String(params.expectedDateRaw || "").trim();

    if (!Number.isInteger(sheetRow) || sheetRow < 2) {
      throw new Error("Riga non valida su Risultati: " + sheetRow);
    }
    if (!ALLOWED_BG_VALUES.includes(value)) {
      throw new Error("Valore non ammesso per BG (solo 'S\u00ec' o 'No'): " + value);
    }

    // Rilettura obbligatoria della colonna A sulla riga target per sicurezza
    const checkRes = await apiGet(
      "/values/" +
        encodeURIComponent("Risultati!A" + sheetRow) +
        "?valueRenderOption=FORMATTED_VALUE"
    );
    const actualDateRaw =
      checkRes.values && checkRes.values[0] && checkRes.values[0][0]
        ? String(checkRes.values[0][0]).trim()
        : "";

    if (!actualDateRaw) {
      throw new Error("La riga " + sheetRow + " di Risultati non contiene una data.");
    }
    if (expectedDateRaw && actualDateRaw !== expectedDateRaw) {
      throw new Error(
        "La data alla riga " +
          sheetRow +
          " non coincide (" +
          actualDateRaw +
          "). Aggiorna Risultati e riprova."
      );
    }

    const a1Range = "BG" + sheetRow;
    return authorizedPutValues("Risultati", a1Range, [[value]]);
  }

  window.GPQD_GUARD = {
    ALLOWED_MEAL_TYPES,
    ALLOWED_BG_VALUES,
    parseDecimalNumber,
    colIndexToLetter,
    isWriting: () => writeInProgress,
    writeMeal,
    writeMealsBatch,
    prepareNutrientWrite,
    writeNutrient,
    updateNutrientRow,
    writeAttivitaFisica,
    updateMealCell,
    deleteMealCell
  };
})();