(function () {
  "use strict";

  const { STORAGE_KEYS, MONTHLY_SHEET_REGEX } = window.GPQD_CONFIG;
  const { authorizedFetch } = window.GPQD_AUTH;

  const MONTHS_IT = {
    gennaio: 1,
    febbraio: 2,
    marzo: 3,
    aprile: 4,
    maggio: 5,
    giugno: 6,
    luglio: 7,
    agosto: 8,
    settembre: 9,
    ottobre: 10,
    novembre: 11,
    dicembre: 12
  };

  const MONTHS_SHORT = [
    "",
    "Gen",
    "Feb",
    "Mar",
    "Apr",
    "Mag",
    "Giu",
    "Lug",
    "Ago",
    "Set",
    "Ott",
    "Nov",
    "Dic"
  ];

  const MONTH_CODE_ORDER = {
    Gen: 1,
    Feb: 2,
    Mar: 3,
    Apr: 4,
    Mag: 5,
    Giu: 6,
    Lug: 7,
    Ago: 8,
    Set: 9,
    Ott: 10,
    Nov: 11,
    Dic: 12
  };

  const NUTRIENT_SPECS = [
    { key: "energia", label: "Energia", unit: "kcal", totCol: 1, kcalFactor: 0 },
    { key: "grassi", label: "Grassi", unit: "g", totCol: 8, kcalFactor: 9 },
    { key: "saturi", label: "di cui saturi", unit: "g", totCol: 15, kcalFactor: 9 },
    { key: "carboidrati", label: "Carboidrati", unit: "g", totCol: 22, kcalFactor: 4 },
    { key: "zuccheri", label: "di cui zuccheri", unit: "g", totCol: 29, kcalFactor: 4 },
    { key: "fibre", label: "Fibre", unit: "g", totCol: 36, kcalFactor: 0 },
    { key: "proteine", label: "Proteine", unit: "g", totCol: 43, kcalFactor: 4 },
    { key: "sale", label: "Sale", unit: "g", totCol: 50, kcalFactor: 0 }
  ];

  const MEAL_TYPES = ["Clz", "Prz", "Cen", "Ser", "Out", "Acd"];

  function compareMonthCodes(a, b) {
    const mA = a.match(/^([A-Za-z]{3})(\d{2})$/);
    const mB = b.match(/^([A-Za-z]{3})(\d{2})$/);
    if (!mA || !mB) return a.localeCompare(b);
    const yearA = 2000 + Number(mA[2]);
    const yearB = 2000 + Number(mB[2]);
    if (yearA !== yearB) return yearA - yearB;
    const monA = MONTH_CODE_ORDER[mA[1]] || 0;
    const monB = MONTH_CODE_ORDER[mB[1]] || 0;
    return monA - monB;
  }

  function getSheetId() {
    return (localStorage.getItem(STORAGE_KEYS.SHEET_ID) || "").trim();
  }

  async function apiGet(pathAndQuery) {
    const sheetId = getSheetId();
    if (!sheetId) {
      throw new Error("ID del foglio Google non configurato nelle Impostazioni.");
    }
    const url =
      "https://sheets.googleapis.com/v4/spreadsheets/" +
      encodeURIComponent(sheetId) +
      pathAndQuery;
    const res = await authorizedFetch(url, { method: "GET" });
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
    return res.json();
  }

  function parseItalianNumber(raw) {
    if (raw === null || raw === undefined) return 0;
    if (typeof raw === "number") return Number.isFinite(raw) ? raw : 0;
    const str = String(raw).trim();
    if (!str) return 0;
    let normalized = str.replace(/\s+/g, "").replace(/%/g, "");
    if (normalized.includes(",") && normalized.includes(".")) {
      if (normalized.lastIndexOf(",") > normalized.lastIndexOf(".")) {
        normalized = normalized.replace(/\./g, "").replace(",", ".");
      } else {
        normalized = normalized.replace(/,/g, "");
      }
    } else if (normalized.includes(",")) {
      normalized = normalized.replace(",", ".");
    }
    const num = Number(normalized);
    return Number.isFinite(num) ? num : 0;
  }

  function parseItalianDateLabel(raw) {
    if (!raw) return null;
    const str = String(raw).trim();
    if (!str) return null;

    const mText = str.match(/(\d{1,2})\s+([a-zA-Zàèéìòù]+)\s+(\d{4})/i);
    if (mText) {
      const day = Number(mText[1]);
      const monthName = mText[2].toLowerCase();
      const year = Number(mText[3]);
      const month = MONTHS_IT[monthName];
      if (month && day >= 1 && day <= 31) {
        const yy = String(year).slice(-2);
        const sheetCode = MONTHS_SHORT[month] + yy;
        const isoDate =
          String(year) +
          "-" +
          String(month).padStart(2, "0") +
          "-" +
          String(day).padStart(2, "0");
        return {
          raw: str,
          day,
          month,
          year,
          sheetCode,
          isoDate
        };
      }
    }

    const mSlash = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (mSlash) {
      const day = Number(mSlash[1]);
      const month = Number(mSlash[2]);
      const year = Number(mSlash[3]);
      if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        const yy = String(year).slice(-2);
        const sheetCode = MONTHS_SHORT[month] + yy;
        const isoDate =
          String(year) +
          "-" +
          String(month).padStart(2, "0") +
          "-" +
          String(day).padStart(2, "0");
        return {
          raw: str,
          day,
          month,
          year,
          sheetCode,
          isoDate
        };
      }
    }

    return null;
  }

  function getTodayIsoLocal() {
    const now = new Date();
    return (
      String(now.getFullYear()) +
      "-" +
      String(now.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(now.getDate()).padStart(2, "0")
    );
  }

  function round2(num) {
    return Math.round((num + Number.EPSILON) * 100) / 100;
  }

  function extractRowMetrics(row) {
    const metrics = {};
    for (let i = 0; i < NUTRIENT_SPECS.length; i++) {
      const spec = NUTRIENT_SPECS[i];
      const base = spec.totCol;
      metrics[spec.key] = {
        tot: parseItalianNumber(row[base]),
        Clz: parseItalianNumber(row[base + 1]),
        Prz: parseItalianNumber(row[base + 2]),
        Cen: parseItalianNumber(row[base + 3]),
        Ser: parseItalianNumber(row[base + 4]),
        Out: parseItalianNumber(row[base + 5]),
        Acd: parseItalianNumber(row[base + 6])
      };
    }
    const bgRaw = row[58] !== undefined ? String(row[58]).trim() : "";
    const biVal = parseItalianNumber(row[60]);
    return {
      metrics,
      attivitaFisica: bgRaw,
      scartoCalorico: biVal
    };
  }

  function parseSummaryBlock(rows, startIdx, labels) {
    const rowTot = rows[startIdx] || [];
    const rowMedia =
      startIdx + 1 < rows.length &&
      String((rows[startIdx + 1] || [])[0] || "").trim() === labels.media
        ? rows[startIdx + 1]
        : [];
    const rowPct =
      startIdx + 2 < rows.length &&
      String((rows[startIdx + 2] || [])[0] || "").trim() === "%"
        ? rows[startIdx + 2]
        : [];

    let rowIdeale = [];
    let rowMediaIdeale = [];
    let rowScarto = [];
    let rowMedio = [];

    for (let r = startIdx + 1; r < Math.min(rows.length, startIdx + 14); r++) {
      const lbl = String((rows[r] || [])[0] || "").trim();
      if (lbl === labels.ideale) {
        rowIdeale = rows[r];
        if (r + 1 < rows.length) rowMediaIdeale = rows[r + 1];
      } else if (lbl === labels.scarto) {
        rowScarto = rows[r];
        if (r + 1 < rows.length) rowMedio = rows[r + 1];
        break;
      }
    }

    const totExtracted = extractRowMetrics(rowTot);
    const mediaExtracted = extractRowMetrics(rowMedia);
    const nutrients = {};

    for (let i = 0; i < NUTRIENT_SPECS.length; i++) {
      const spec = NUTRIENT_SPECS[i];
      const col = spec.totCol;
      const pctRaw = rowPct[col];
      const hasPct = pctRaw !== undefined && String(pctRaw).trim() !== "";
      nutrients[spec.key] = {
        tot: totExtracted.metrics[spec.key].tot,
        byMeal: {
          Clz: totExtracted.metrics[spec.key].Clz,
          Prz: totExtracted.metrics[spec.key].Prz,
          Cen: totExtracted.metrics[spec.key].Cen,
          Ser: totExtracted.metrics[spec.key].Ser,
          Out: totExtracted.metrics[spec.key].Out,
          Acd: totExtracted.metrics[spec.key].Acd
        },
        media: mediaExtracted.metrics[spec.key].tot,
        mediaByMeal: {
          Clz: mediaExtracted.metrics[spec.key].Clz,
          Prz: mediaExtracted.metrics[spec.key].Prz,
          Cen: mediaExtracted.metrics[spec.key].Cen,
          Ser: mediaExtracted.metrics[spec.key].Ser,
          Out: mediaExtracted.metrics[spec.key].Out,
          Acd: mediaExtracted.metrics[spec.key].Acd
        },
        pct: hasPct ? parseItalianNumber(pctRaw) : null,
        ideale: parseItalianNumber(rowIdeale[col]),
        mediaIdeale: parseItalianNumber(rowMediaIdeale[col]),
        scarto: parseItalianNumber(rowScarto[col]),
        medio: parseItalianNumber(rowMedio[col])
      };
    }

    return {
      label: labels.tot,
      daysCount: null,
      scartoCaloricoTot: totExtracted.scartoCalorico,
      nutrients
    };
  }

  function buildMonthlySummary(monthCode, dayRows, idealMediaMap, todayIso) {
    const pastDays = dayRows.filter(
      (d) => d.dateInfo.sheetCode === monthCode && d.dateInfo.isoDate < todayIso
    );
    const count = pastDays.length;
    const nutrients = {};

    for (let i = 0; i < NUTRIENT_SPECS.length; i++) {
      const spec = NUTRIENT_SPECS[i];
      let sumTot = 0;
      const sumMeals = { Clz: 0, Prz: 0, Cen: 0, Ser: 0, Out: 0, Acd: 0 };

      for (let d = 0; d < pastDays.length; d++) {
        const m = pastDays[d].metrics[spec.key];
        sumTot += m.tot;
        for (let t = 0; t < MEAL_TYPES.length; t++) {
          const meal = MEAL_TYPES[t];
          sumMeals[meal] += m[meal];
        }
      }

      const tot = round2(sumTot);
      const media = count > 0 ? round2(tot / count) : 0;
      const byMeal = {};
      const mediaByMeal = {};
      for (let t = 0; t < MEAL_TYPES.length; t++) {
        const meal = MEAL_TYPES[t];
        byMeal[meal] = round2(sumMeals[meal]);
        mediaByMeal[meal] = count > 0 ? round2(byMeal[meal] / count) : 0;
      }

      const mediaIdeale = idealMediaMap[spec.key] || 0;
      const ideale = round2(count * mediaIdeale);
      const scarto = round2(tot - ideale);
      const medio = count > 0 ? round2(media - mediaIdeale) : 0;

      nutrients[spec.key] = {
        tot,
        byMeal,
        media,
        mediaByMeal,
        pct: null,
        ideale,
        mediaIdeale,
        scarto,
        medio
      };
    }

    const kcalMedia = nutrients.energia.media;
    for (let i = 0; i < NUTRIENT_SPECS.length; i++) {
      const spec = NUTRIENT_SPECS[i];
      if (spec.kcalFactor > 0) {
        if (kcalMedia > 0) {
          nutrients[spec.key].pct = round2(
            (nutrients[spec.key].media * spec.kcalFactor * 100) / kcalMedia
          );
        } else {
          nutrients[spec.key].pct = 0;
        }
      }
    }

    const scartoCaloricoTot = round2(
      pastDays.reduce((acc, d) => acc + d.scartoCalorico, 0)
    );

    return {
      label: "Mese: " + monthCode,
      daysCount: count,
      scartoCaloricoTot,
      nutrients
    };
  }

  async function inspectSpreadsheet() {
    const meta = await apiGet(
      "?fields=properties.title,sheets.properties(sheetId,title,index)"
    );
    const title = meta.properties ? meta.properties.title : "Senza titolo";
    const allSheets = (meta.sheets || []).map((s) => s.properties.title);

    const hasNutrienti = allSheets.includes("Nutrienti");
    const hasRisultati = allSheets.includes("Risultati");
    const monthlySheets = allSheets
      .filter((name) => MONTHLY_SHEET_REGEX.test(name))
      .sort(compareMonthCodes);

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

  async function loadRisultatiData() {
    const [meta, valuesRes] = await Promise.all([
      apiGet("?fields=properties.title,sheets.properties(title)"),
      apiGet("/values/Risultati!A:BI?valueRenderOption=FORMATTED_VALUE")
    ]);

    const allSheets = (meta.sheets || []).map((s) => s.properties.title);
    const monthlySheets = allSheets.filter((name) => MONTHLY_SHEET_REGEX.test(name));
    const rows = valuesRes.values || [];
    const todayIso = getTodayIsoLocal();

    const dayRows = [];
    let summaryStartIdx = -1;

    for (let r = 1; r < rows.length; r++) {
      const row = rows[r] || [];
      const colA = row[0] !== undefined ? String(row[0]).trim() : "";
      if (!colA) {
        if (dayRows.length > 0) {
          summaryStartIdx = r + 1;
          break;
        }
        continue;
      }
      if (colA === "Tot") {
        summaryStartIdx = r;
        break;
      }
      const dateInfo = parseItalianDateLabel(colA);
      if (dateInfo) {
        const extracted = extractRowMetrics(row);
        dayRows.push({
          sheetRow: r + 1,
          dateInfo,
          metrics: extracted.metrics,
          attivitaFisica: extracted.attivitaFisica,
          scartoCalorico: extracted.scartoCalorico
        });
      }
    }

    let idxTot = -1;
    let idxNoMpc = -1;
    let idxMpc = -1;

    const scanStart = summaryStartIdx > 0 ? summaryStartIdx : 1;
    for (let r = scanStart; r < rows.length; r++) {
      const lbl = String((rows[r] || [])[0] || "").trim();
      if (lbl === "Tot" && idxTot === -1) idxTot = r;
      else if (lbl === "Tot no MPC" && idxNoMpc === -1) idxNoMpc = r;
      else if (lbl === "Tot MPC" && idxMpc === -1) idxMpc = r;
    }

    const summaryAll =
      idxTot !== -1
        ? parseSummaryBlock(rows, idxTot, {
            tot: "Tot",
            media: "Media",
            ideale: "Ideale",
            scarto: "Scarto"
          })
        : null;

    const summaryNoMpc =
      idxNoMpc !== -1
        ? parseSummaryBlock(rows, idxNoMpc, {
            tot: "Tot no MPC",
            media: "Media no MPC",
            ideale: "Ideale no MPC",
            scarto: "Scarto no MPC"
          })
        : null;

    const summaryMpc =
      idxMpc !== -1
        ? parseSummaryBlock(rows, idxMpc, {
            tot: "Tot MPC",
            media: "Media MPC",
            ideale: "Ideale MPC",
            scarto: "Scarto MPC"
          })
        : null;

    const idealMediaMap = {};
    for (let i = 0; i < NUTRIENT_SPECS.length; i++) {
      const k = NUTRIENT_SPECS[i].key;
      idealMediaMap[k] =
        summaryAll && summaryAll.nutrients[k]
          ? summaryAll.nutrients[k].mediaIdeale
          : 0;
    }

    const monthSet = new Set(monthlySheets);
    for (let d = 0; d < dayRows.length; d++) {
      const code = dayRows[d].dateInfo.sheetCode;
      if (MONTHLY_SHEET_REGEX.test(code)) {
        monthSet.add(code);
      }
    }
    const availableMonths = Array.from(monthSet).sort(compareMonthCodes);

    const monthlySummaries = {};
    for (let m = 0; m < availableMonths.length; m++) {
      const code = availableMonths[m];
      monthlySummaries[code] = buildMonthlySummary(
        code,
        dayRows,
        idealMediaMap,
        todayIso
      );
    }

    let idealLimits = null;
	    let foundIdeale = false;
	    for (let r = 0; r < rows.length; r++) {
	      const labelA = rows[r] && rows[r][0] ? String(rows[r][0]).trim().toLowerCase() : "";
	      if (labelA === "ideale") {
	        foundIdeale = true;
	        continue;
	      }
	      if (foundIdeale && labelA === "media") {
	        idealLimits = {};
	        for (let i = 0; i < NUTRIENT_SPECS.length; i++) {
	          const spec = NUTRIENT_SPECS[i];
	          const rawVal = rows[r][spec.totCol];
	          idealLimits[spec.key] = parseItalianNumber(rawVal);
	        }
	        break;
	      }
    }

    return {
      title: meta.properties ? meta.properties.title : "Foglio",
      todayIso,
      dayRows,
      availableMonths,
      summaryAll,
      summaryNoMpc,
      summaryMpc,
      monthlySummaries,
      idealLimits
    };
  }

  async function loadNutrientiList() {
  	const res = await apiGet("/values/Nutrienti!A3:K300?valueRenderOption=FORMATTED_VALUE");
  	const rows = res.values || [];
  	const foods = [];

	for (let i = 0; i < rows.length; i++) {
  	  const row = rows[i] || [];
  	  const nome = row[0] !== undefined ? String(row[0]).trim() : "";
  	  if (!nome) continue;

	  foods.push({
  		sheetRow: i + 3,
  		nome,
		energia: parseItalianNumber(row[1]),
  		grassi: parseItalianNumber(row[2]),
  		saturi: parseItalianNumber(row[3]),
  		carboidrati: parseItalianNumber(row[4]),
  		zuccheri: parseItalianNumber(row[5]),
  		fibre: parseItalianNumber(row[6]),
  		proteine: parseItalianNumber(row[7]),
  		sale: parseItalianNumber(row[8]),
		quantitaTipica: parseItalianNumber(row[9]),
		nota: row[10] !== undefined ? String(row[10]).trim() : ""
	  });
	}

	foods.sort((a, b) => a.nome.localeCompare(b.nome, "it", { sensitivity: "base" }));
	return foods;
  }

  async function findMonthlyDaySlot(isoDate) {
    const parts = String(isoDate || "").split("-");
    if (parts.length !== 3) {
      throw new Error("Data non valida.");
    }
    const year = Number(parts[0]);
    const month = Number(parts[1]);
    const day = Number(parts[2]);
    const sheetName = MONTHS_SHORT[month] + String(year).slice(-2);

    const meta = await apiGet("?fields=sheets.properties(title)");
    const allSheets = (meta.sheets || []).map((s) => s.properties.title);
    if (!allSheets.includes(sheetName)) {
      return {
        sheetExists: false,
        sheetName,
        dateFound: false
      };
    }

    // Legge colonna A del foglio mensile per trovare la riga esatta della data
    const colARes = await apiGet(
      "/values/" +
        encodeURIComponent(sheetName + "!A1:A400") +
        "?valueRenderOption=FORMATTED_VALUE"
    );
    const colARows = colARes.values || [];
    let dateRow = -1;
    let dateLabel = "";

    for (let r = 0; r < colARows.length; r++) {
      const raw = colARows[r] && colARows[r][0] ? String(colARows[r][0]).trim() : "";
      if (!raw) continue;
      const parsed = parseItalianDateLabel(raw);
      if (parsed && parsed.isoDate === isoDate) {
        dateRow = r + 1;
        dateLabel = parsed.raw;
        break;
      }
    }

    if (dateRow === -1) {
      return {
        sheetExists: true,
        sheetName,
        dateFound: false
      };
    }

    // Legge le righe r-1 (tipologie) e r (alimenti) sulle colonne B..Z (25 colonne)
    const blockRange = sheetName + "!B" + (dateRow - 1) + ":Z" + dateRow;
    const blockRes = await apiGet(
      "/values/" + encodeURIComponent(blockRange) + "?valueRenderOption=FORMATTED_VALUE"
    );
    const blockRows = blockRes.values || [];
    const typesRow = blockRows[0] || [];
    const foodsRow = blockRows[1] || [];

    let firstFreeColIdx = -1;
    let usedCount = 0;
    const freeColLetters = [];

    for (let c = 0; c < 25; c++) {
      const tVal = typesRow[c] !== undefined ? String(typesRow[c]).trim() : "";
      const fVal = foodsRow[c] !== undefined ? String(foodsRow[c]).trim() : "";
      if (tVal === "" && fVal === "") {
        if (firstFreeColIdx === -1) firstFreeColIdx = c;
        freeColLetters.push(String.fromCharCode(66 + c));
      } else {
        usedCount++;
      }
    }

    const colLetter =
      firstFreeColIdx !== -1 ? String.fromCharCode(66 + firstFreeColIdx) : null;

    return {
      sheetExists: true,
      sheetName,
      dateFound: true,
      dateRow,
      dateLabel,
      usedCount,
      isFull: firstFreeColIdx === -1,
      firstFreeColLetter: colLetter,
      freeColLetters
    };
  }

  // Legge i pasti del giorno dal foglio mensile (r-1: Tipologia, r: Descrizione, r+1: Quantita, r+2: kcal)
  async function loadMonthlyDayMeals(isoDate) {
    const slot = await findMonthlyDaySlot(isoDate);
    if (!slot.sheetExists || !slot.dateFound) {
      return {
        sheetExists: slot.sheetExists,
        sheetName: slot.sheetName,
        dateFound: slot.dateFound,
        dateLabel: slot.dateLabel || isoDate,
        meals: []
      };
    }

    const r = slot.dateRow;
    const range = encodeURIComponent(slot.sheetName + "!B" + (r - 1) + ":Z" + (r + 2));
    const res = await apiGet("/values/" + range + "?valueRenderOption=FORMATTED_VALUE");
    const grid = res.values || [];
    const typesRow = grid[0] || [];
    const namesRow = grid[1] || [];
    const qtysRow = grid[2] || [];
    const kcalsRow = grid[3] || [];

    const meals = [];
    for (let c = 0; c < 25; c++) {
      const tipo = typesRow[c] !== undefined ? String(typesRow[c]).trim() : "";
      const nome = namesRow[c] !== undefined ? String(namesRow[c]).trim() : "";
      const qtyRaw = qtysRow[c] !== undefined ? String(qtysRow[c]).trim() : "";
      const kcalRaw = kcalsRow[c] !== undefined ? String(kcalsRow[c]).trim() : "";
      if (!tipo && !nome) continue;

      meals.push({
        colLetter: String.fromCharCode(66 + c),
        tipo,
        nome,
        qty: parseItalianNumber(qtyRaw),
        kcal: parseItalianNumber(kcalRaw)
      });
    }

    return {
      sheetExists: true,
      sheetName: slot.sheetName,
      dateFound: true,
      dateRow: r,
      dateLabel: slot.dateLabel,
      meals
    };
  }

  window.GPQD_READER = {
    NUTRIENT_SPECS,
    MEAL_TYPES,
    compareMonthCodes,
    getTodayIsoLocal,
    getSheetId,
    apiGet,
    inspectSpreadsheet,
    loadRisultatiData,
    loadNutrientiList,
    findMonthlyDaySlot,
    loadMonthlyDayMeals
  };;
})();