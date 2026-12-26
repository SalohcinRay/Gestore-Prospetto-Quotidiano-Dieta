(function () {
  "use strict";

  const { NUTRIENT_SPECS, MEAL_TYPES, loadRisultatiData } = window.GPQD_READER;

  const guard = window.GPQD_GUARD;
  let showFlashFn = null;

  let cachedData = null;
  let currentPeriod = "ALL";
  let currentSubview = "riepilogo";
  let isLoading = false;

  function fmtNum(val, decimals) {
    if (val === null || val === undefined || !Number.isFinite(val)) return "-";
    const d = decimals !== undefined ? decimals : 2;
    return val.toLocaleString("it-IT", {
      minimumFractionDigits: 0,
      maximumFractionDigits: d
    });
  }

  function fmtSigned(val, decimals) {
    if (val === null || val === undefined || !Number.isFinite(val)) return "-";
    const prefix = val > 0 ? "+" : "";
    return prefix + fmtNum(val, decimals);
  }

  function createEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = text;
    return el;
  }

  let periodOptions = [
    { value: "ALL", label: "Generale (dal foglio)" },
    { value: "NO_MPC", label: "Sezione no MPC (dal foglio)" },
    { value: "MPC", label: "Sezione MPC (dal foglio)" }
  ];

  function closePeriodMenu() {
    const menu = document.getElementById("ris-period-menu");
    const trigger = document.getElementById("ris-period-trigger");
    if (menu) menu.classList.add("hidden");
    if (trigger) trigger.setAttribute("aria-expanded", "false");
  }

  function renderPeriodCombo() {
    const labelEl = document.getElementById("ris-period-label");
    const menu = document.getElementById("ris-period-menu");
    if (!menu) return;

    const currentOpt = periodOptions.find((o) => !o.sep && o.value === currentPeriod);
    if (labelEl) {
      labelEl.textContent = currentOpt ? currentOpt.label : "Generale (dal foglio)";
    }

    menu.textContent = "";
    for (let i = 0; i < periodOptions.length; i++) {
      const opt = periodOptions[i];
      if (opt.sep) {
        menu.appendChild(createEl("div", "w2k-combo-sep", opt.label));
        continue;
      }
      const btn = createEl(
        "button",
        "w2k-combo-opt" + (opt.value === currentPeriod ? " selected" : ""),
        opt.label
      );
      btn.type = "button";
      btn.setAttribute("role", "option");
      btn.setAttribute("aria-selected", opt.value === currentPeriod ? "true" : "false");
      btn.addEventListener("click", () => {
        currentPeriod = opt.value;
        closePeriodMenu();
        renderPeriodCombo();
        render();
      });
      menu.appendChild(btn);
    }
  }

  function populatePeriodSelect(data) {
    const nextOptions = [
      { value: "ALL", label: "Generale (dal foglio)" },
      { value: "NO_MPC", label: "Sezione no MPC (dal foglio)" },
      { value: "MPC", label: "Sezione MPC (dal foglio)" }
    ];

    if (data && data.availableMonths && data.availableMonths.length > 0) {
      nextOptions.push({ sep: true, label: "Riepilogo Mensile" });
      for (let m = 0; m < data.availableMonths.length; m++) {
        const code = data.availableMonths[m];
        nextOptions.push({ value: "MONTH:" + code, label: "Mese: " + code });
      }
    }

    periodOptions = nextOptions;
    const exists = periodOptions.some((o) => !o.sep && o.value === currentPeriod);
    if (!exists) currentPeriod = "ALL";
    renderPeriodCombo();
  }

  function getActiveSummary(data) {
    if (!data) return null;
    if (currentPeriod === "ALL") return data.summaryAll;
    if (currentPeriod === "NO_MPC") return data.summaryNoMpc;
    if (currentPeriod === "MPC") return data.summaryMpc;
    if (currentPeriod.startsWith("MONTH:")) {
      const code = currentPeriod.slice(6);
      return data.monthlySummaries[code] || null;
    }
    return data.summaryAll;
  }

  function getFilteredDays(data) {
    if (!data || !data.dayRows) return [];
    if (currentPeriod === "NO_MPC") {
      return data.dayRows.slice(0, 12);
    }
    if (currentPeriod === "MPC") {
      return data.dayRows.slice(12);
    }
    if (currentPeriod.startsWith("MONTH:")) {
      const code = currentPeriod.slice(6);
      return data.dayRows.filter((d) => d.dateInfo.sheetCode === code);
    }
    return data.dayRows;
  }

  function renderRiepilogoSubview(container, summary) {
    if (!summary) {
      const box = createEl("div", "w2k-box");
      box.appendChild(createEl("p", "info-text", "Sezione non trovata nel foglio Risultati."));
      container.appendChild(box);
      return;
    }

    const en = summary.nutrients.energia;
    const kpiBox = createEl("div", "w2k-box");
    kpiBox.appendChild(createEl("h3", "section-title", "Bilancio Energetico (" + summary.label + ")"));

    const strip = createEl("div", "ris-kpi-strip");

    const cell1 = createEl("div", "ris-kpi-cell");
    cell1.appendChild(createEl("span", "ris-kpi-lbl", "Media Kcal/g"));
    cell1.appendChild(createEl("span", "ris-kpi-val", fmtNum(en.media, 2)));
    strip.appendChild(cell1);

    const cell2 = createEl("div", "ris-kpi-cell");
    cell2.appendChild(createEl("span", "ris-kpi-lbl", "Scarto vs 2000"));
    const scartoSpan = createEl(
      "span",
      "ris-kpi-val " + (en.scarto <= 0 ? "val-pos" : "val-neg"),
      fmtSigned(en.scarto, 1)
    );
    cell2.appendChild(scartoSpan);
    strip.appendChild(cell2);

    const cell3 = createEl("div", "ris-kpi-cell");
    cell3.appendChild(createEl("span", "ris-kpi-lbl", "Scarto con Att.Fis."));
    const biSpan = createEl(
      "span",
      "ris-kpi-val " + (summary.scartoCaloricoTot <= 0 ? "val-pos" : "val-neg"),
      fmtSigned(summary.scartoCaloricoTot, 1)
    );
    cell3.appendChild(biSpan);
    strip.appendChild(cell3);

    kpiBox.appendChild(strip);
    container.appendChild(kpiBox);

    const tableBox = createEl("div", "w2k-box");
    tableBox.appendChild(createEl("h3", "section-title", "Totali, Medie, Percentuali e Scarti"));

    const wrap = createEl("div", "ris-table-wrap");
    const table = createEl("table", "ris-table");

    const thead = document.createElement("thead");
    const trHead = document.createElement("tr");
    const headers = ["Nutriente", "Totale", "Media", "%", "Ideale", "Scarto"];
    for (let h = 0; h < headers.length; h++) {
      trHead.appendChild(createEl("th", null, headers[h]));
    }
    thead.appendChild(trHead);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    for (let i = 0; i < NUTRIENT_SPECS.length; i++) {
      const spec = NUTRIENT_SPECS[i];
      const n = summary.nutrients[spec.key];
      const tr = document.createElement("tr");

      tr.appendChild(createEl("td", null, spec.label + " (" + spec.unit + ")"));
      tr.appendChild(createEl("td", null, fmtNum(n.tot, 2)));
      tr.appendChild(createEl("td", null, fmtNum(n.media, 2)));
      tr.appendChild(createEl("td", null, n.pct !== null ? fmtNum(n.pct, 2) + "%" : "-"));
      tr.appendChild(createEl("td", null, fmtNum(n.ideale, 0)));
      tr.appendChild(createEl("td", null, fmtSigned(n.scarto, 2)));

      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    wrap.appendChild(table);
    tableBox.appendChild(wrap);
    container.appendChild(tableBox);
  }

  function renderTipologieSubview(container, summary) {
    if (!summary) return;

    const boxTot = createEl("div", "w2k-box");
    boxTot.appendChild(createEl("h3", "section-title", "Totali per Tipologia di Pasto"));

    const wrapTot = createEl("div", "ris-table-wrap");
    const tableTot = createEl("table", "ris-table");
    const theadTot = document.createElement("thead");
    const trH1 = document.createElement("tr");
    trH1.appendChild(createEl("th", null, "Nutriente"));
    for (let t = 0; t < MEAL_TYPES.length; t++) {
      const meal = MEAL_TYPES[t];
      trH1.appendChild(createEl("th", "meal-th-" + meal, meal));
    }
    trH1.appendChild(createEl("th", null, "Tot"));
    theadTot.appendChild(trH1);
    tableTot.appendChild(theadTot);

    const tbodyTot = document.createElement("tbody");
    for (let i = 0; i < NUTRIENT_SPECS.length; i++) {
      const spec = NUTRIENT_SPECS[i];
      const n = summary.nutrients[spec.key];
      const tr = document.createElement("tr");
      tr.appendChild(createEl("td", null, spec.label));
      for (let t = 0; t < MEAL_TYPES.length; t++) {
        const meal = MEAL_TYPES[t];
        tr.appendChild(createEl("td", "meal-td-" + meal, fmtNum(n.byMeal[meal], 1)));
      }
      tr.appendChild(createEl("td", null, fmtNum(n.tot, 1)));
      tbodyTot.appendChild(tr);
    }
    tableTot.appendChild(tbodyTot);
    wrapTot.appendChild(tableTot);
    boxTot.appendChild(wrapTot);
    container.appendChild(boxTot);

    const boxMed = createEl("div", "w2k-box");
    boxMed.appendChild(createEl("h3", "section-title", "Media Giornaliera per Pasto"));

    const wrapMed = createEl("div", "ris-table-wrap");
    const tableMed = createEl("table", "ris-table");
    const theadMed = document.createElement("thead");
    const trH2 = document.createElement("tr");
    trH2.appendChild(createEl("th", null, "Nutriente"));
    for (let t = 0; t < MEAL_TYPES.length; t++) {
      const meal = MEAL_TYPES[t];
      trH2.appendChild(createEl("th", "meal-th-" + meal, meal));
    }
    trH2.appendChild(createEl("th", null, "Media"));
    theadMed.appendChild(trH2);
    tableMed.appendChild(theadMed);

    const tbodyMed = document.createElement("tbody");
    for (let i = 0; i < NUTRIENT_SPECS.length; i++) {
      const spec = NUTRIENT_SPECS[i];
      const n = summary.nutrients[spec.key];
      const tr = document.createElement("tr");
      tr.appendChild(createEl("td", null, spec.label));
      for (let t = 0; t < MEAL_TYPES.length; t++) {
        const meal = MEAL_TYPES[t];
        tr.appendChild(createEl("td", "meal-td-" + meal, fmtNum(n.mediaByMeal[meal], 1)));
      }
      tr.appendChild(createEl("td", null, fmtNum(n.media, 1)));
      tbodyMed.appendChild(tr);
    }
    tableMed.appendChild(tbodyMed);
    wrapMed.appendChild(tableMed);
    boxMed.appendChild(wrapMed);
    container.appendChild(boxMed);
  }

  function openBgConfirmModal(summaryLines, onConfirm) {
    const modal = document.getElementById("confirm-write-modal");
    const body = document.getElementById("confirm-write-body");
    const btnOk = document.getElementById("btn-confirm-write-ok");
    const btnCancel = document.getElementById("btn-confirm-write-cancel");
    if (!modal || !body || !btnOk || !btnCancel) return;

    body.textContent = "";
    for (let i = 0; i < summaryLines.length; i++) {
      const row = createEl("div", "diag-row");
      const strong = createEl("strong", null, summaryLines[i].label + " ");
      row.appendChild(strong);
      row.appendChild(document.createTextNode(summaryLines[i].value));
      body.appendChild(row);
    }

    const newOk = btnOk.cloneNode(true);
    const newCancel = btnCancel.cloneNode(true);
    btnOk.parentNode.replaceChild(newOk, btnOk);
    btnCancel.parentNode.replaceChild(newCancel, btnCancel);

    newCancel.addEventListener("click", () => {
      modal.classList.add("hidden");
    });

    newOk.addEventListener("click", async () => {
      newOk.disabled = true;
      newCancel.disabled = true;
      newOk.textContent = "Salvataggio...";
      try {
        await onConfirm();
        modal.classList.add("hidden");
      } finally {
        newOk.disabled = false;
        newCancel.disabled = false;
        newOk.textContent = "Conferma e Scrivi";
      }
    });

    modal.classList.remove("hidden");
  }

  function openDayDetailModal(dayObj) {
    const modal = document.getElementById("day-detail-modal");
    const title = document.getElementById("day-detail-title");
    const body = document.getElementById("day-detail-body");
    if (!modal || !title || !body) return;

    title.textContent = dayObj.dateInfo.raw;
    body.textContent = "";

    // Barra modifica Attivita Fisica (BG: Sì / No)
    const bgBar = createEl("div", "bg-edit-bar");
    bgBar.appendChild(createEl("span", "bg-edit-label", "Attivit\u00e0 Fisica (BG):"));

    const btnsWrap = createEl("div", "bg-edit-btns");
    const feedbackBox = createEl("div", "pasto-feedback-box hidden");

	const bgOptions = ["S\u00ec", "No"];
    for (let i = 0; i < bgOptions.length; i++) {
      const optVal = bgOptions[i];
      const isCurrent = dayObj.attivitaFisica === optVal;
      const activeClass = isCurrent ? (optVal === "S\u00ec" ? " active-si" : " active-no") : "";      const btn = createEl("button", "w2k-btn bg-edit-btn" + activeClass, optVal);
      btn.type = "button";

      btn.addEventListener("click", () => {
        if (guard.isWriting()) return;
        if (dayObj.attivitaFisica === optVal) {
          if (showFlashFn) showFlashFn("Valore gia impostato su " + optVal);
          return;
        }

        const targetCell = "Risultati!BG" + dayObj.sheetRow;
        const lines = [
          { label: "Foglio:", value: "Risultati" },
          { label: "Giorno:", value: dayObj.dateInfo.raw },
          { label: "Cella:", value: targetCell },
          {
            label: "Attivita Fisica:",
            value: (dayObj.attivitaFisica || "(vuoto)") + " -> " + optVal
          }
        ];

        openBgConfirmModal(lines, async () => {
          try {
            await guard.writeAttivitaFisica({
              sheetRow: dayObj.sheetRow,
              value: optVal,
              expectedDateRaw: dayObj.dateInfo.raw
            });

            dayObj.attivitaFisica = optVal;
            if (showFlashFn) showFlashFn("BG aggiornato: " + optVal);

            // Ricarica Risultati per aggiornare BI e riepiloghi ricalcolati dal foglio
            await refresh(null);

            const updatedDay =
              cachedData && cachedData.dayRows
                ? cachedData.dayRows.find((d) => d.sheetRow === dayObj.sheetRow)
                : null;
            openDayDetailModal(updatedDay || dayObj);

            const newFeedback = body.querySelector(".pasto-feedback-box");
            if (newFeedback) {
              newFeedback.textContent =
                "Salvato " + targetCell + " = " + optVal + " con successo.";
              newFeedback.className = "pasto-feedback-box success";
            }
          } catch (err) {
            feedbackBox.textContent = "Salvataggio fallito: " + err.message;
            feedbackBox.className = "pasto-feedback-box error";
          }
        });
      });

      btnsWrap.appendChild(btn);
    }

    bgBar.appendChild(btnsWrap);
    body.appendChild(bgBar);

    const infoLine = createEl("div", "ris-meta-strip");
    infoLine.style.marginBottom = "8px";
    infoLine.textContent =
      "Scarto calorico (BI): " + fmtSigned(dayObj.scartoCalorico, 2) + " kcal";
    body.appendChild(infoLine);

    feedbackBox.style.marginBottom = "8px";
    body.appendChild(feedbackBox);

    const wrap = createEl("div", "ris-table-wrap");
    const table = createEl("table", "ris-table");
    const thead = document.createElement("thead");
    const trH = document.createElement("tr");
    trH.appendChild(createEl("th", null, "Nutriente"));
    for (let t = 0; t < MEAL_TYPES.length; t++) {
      const meal = MEAL_TYPES[t];
      trH.appendChild(createEl("th", "meal-th-" + meal, meal));
    }
    trH.appendChild(createEl("th", null, "Tot"));
    thead.appendChild(trH);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    for (let i = 0; i < NUTRIENT_SPECS.length; i++) {
      const spec = NUTRIENT_SPECS[i];
      const m = dayObj.metrics[spec.key];
      const tr = document.createElement("tr");
      tr.appendChild(createEl("td", null, spec.label));
      for (let t = 0; t < MEAL_TYPES.length; t++) {
        const meal = MEAL_TYPES[t];
        tr.appendChild(createEl("td", "meal-td-" + meal, fmtNum(m[meal], 1)));
      }
      tr.appendChild(createEl("td", null, fmtNum(m.tot, 2)));
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    wrap.appendChild(table);
    body.appendChild(wrap);

    modal.classList.remove("hidden");
  }

  function renderGiorniSubview(container, data) {
    const days = getFilteredDays(data);
    const box = createEl("div", "w2k-box");
    box.appendChild(
      createEl(
        "h3",
        "section-title",
        "Valori Giornalieri (" + days.length + " giorni - tocca per dettaglio)"
      )
    );

    const wrap = createEl("div", "ris-table-wrap");
    const table = createEl("table", "ris-table");
    const thead = document.createElement("thead");
    const trH = document.createElement("tr");
    const cols = ["Data", "Kcal", "Prot", "Carb", "Gras", "Att.Fis", "Scarto"];
    for (let c = 0; c < cols.length; c++) {
      trH.appendChild(createEl("th", null, cols[c]));
    }
    thead.appendChild(trH);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    const ordered = days.slice().reverse();

    for (let i = 0; i < ordered.length; i++) {
      const d = ordered[i];
      const isFutureOrToday = d.dateInfo.isoDate >= data.todayIso;
      const tr = createEl(
        "tr",
        "ris-day-row" + (isFutureOrToday ? " ris-day-future" : "")
      );

      const shortDate =
        String(d.dateInfo.day).padStart(2, "0") +
        "/" +
        String(d.dateInfo.month).padStart(2, "0") +
        "/" +
        String(d.dateInfo.year).slice(-2);

      tr.appendChild(createEl("td", null, shortDate));
      tr.appendChild(createEl("td", null, fmtNum(d.metrics.energia.tot, 0)));
      tr.appendChild(createEl("td", null, fmtNum(d.metrics.proteine.tot, 1)));
      tr.appendChild(createEl("td", null, fmtNum(d.metrics.carboidrati.tot, 1)));
      tr.appendChild(createEl("td", null, fmtNum(d.metrics.grassi.tot, 1)));

      const tdBg = document.createElement("td");
      const bgVal = d.attivitaFisica;
      const pillClass = bgVal === "S\u00ec" ? "si" : bgVal === "No" ? "no" : "none";
      tdBg.appendChild(createEl("span", "bg-pill " + pillClass, bgVal || "-"));
      tr.appendChild(tdBg);

      const tdSc = createEl(
        "td",
        d.scartoCalorico < 0 ? "val-pos" : d.scartoCalorico > 0 ? "val-neg" : "",
        fmtSigned(d.scartoCalorico, 0)
      );
      tr.appendChild(tdSc);

      tr.addEventListener("click", () => openDayDetailModal(d));
      tbody.appendChild(tr);
    }

    table.appendChild(tbody);
    wrap.appendChild(table);
    box.appendChild(wrap);
    container.appendChild(box);
  }

  function render() {
    const content = document.getElementById("ris-content-area");
    const metaStrip = document.getElementById("ris-meta-strip");
    if (!content) return;

    content.textContent = "";

    if (!cachedData) {
      if (metaStrip) metaStrip.classList.add("hidden");
      const box = createEl("div", "w2k-box");
      box.appendChild(
        createEl(
          "p",
          "info-text",
          "Accedi con Google e tocca Aggiorna per visualizzare i Risultati."
        )
      );
      content.appendChild(box);
      return;
    }

    const summary = getActiveSummary(cachedData);
    if (metaStrip) {
      metaStrip.classList.remove("hidden");
      if (summary && summary.daysCount !== null) {
        metaStrip.textContent =
          summary.label + " â€” Giorni conteggiati: " + summary.daysCount;
      } else if (summary) {
        metaStrip.textContent = "Sezione dal foglio: " + summary.label;
      } else {
        metaStrip.textContent = "Dati caricati da Risultati";
      }
    }

    if (currentSubview === "riepilogo") {
      renderRiepilogoSubview(content, summary);
    } else if (currentSubview === "tipologie") {
      renderTipologieSubview(content, summary);
    } else if (currentSubview === "giorni") {
      renderGiorniSubview(content, cachedData);
    }
  }

  async function refresh(showToastFn) {
    if (isLoading) return;
    const content = document.getElementById("ris-content-area");
    if (content) {
      content.textContent = "";
      const box = createEl("div", "w2k-box");
      box.appendChild(createEl("p", "info-text", "Lettura foglio Risultati in corso..."));
      content.appendChild(box);
    }

    isLoading = true;
    try {
      cachedData = await loadRisultatiData();
      populatePeriodSelect(cachedData);
      render();
      if (showToastFn) showToastFn("Risultati aggiornati");
    } catch (err) {
      if (content) {
        content.textContent = "";
        const box = createEl("div", "w2k-box");
        const p = createEl("p", "info-text", "Errore lettura Risultati: " + err.message);
        p.style.color = "#c40000";
        p.style.fontWeight = "700";
        box.appendChild(p);
        content.appendChild(box);
      }
    } finally {
      isLoading = false;
    }
  }

function init(options = {}) {
	showFlashFn = options.showFlash || null;
    const triggerBtn = document.getElementById("ris-period-trigger");
    const comboWrap = document.getElementById("ris-period-combo");
    const refreshBtn = document.getElementById("btn-ris-refresh");
    const closeDetailBtn = document.getElementById("btn-day-detail-close");

    if (triggerBtn) {
      triggerBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const menu = document.getElementById("ris-period-menu");
        if (!menu) return;
        const willOpen = menu.classList.contains("hidden");
        menu.classList.toggle("hidden", !willOpen);
        triggerBtn.setAttribute("aria-expanded", willOpen ? "true" : "false");
      });
    }

    document.addEventListener("click", (e) => {
      if (comboWrap && !comboWrap.contains(e.target)) {
        closePeriodMenu();
      }
    });

    if (refreshBtn) {
      refreshBtn.addEventListener("click", () => {
        refresh(options.showFlash);
      });
    }

    document.querySelectorAll(".ris-subtab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        currentSubview = btn.dataset.subview;
        document.querySelectorAll(".ris-subtab-btn").forEach((b) => {
          b.classList.toggle("active", b === btn);
        });
        render();
      });
    });

    if (closeDetailBtn) {
      closeDetailBtn.addEventListener("click", () => {
        document.getElementById("day-detail-modal").classList.add("hidden");
      });
    }

    renderPeriodCombo();
  }

  function clearCache() {
    cachedData = null;
    render();
  }

  window.GPQD_UI_RISULTATI = {
    init,
    refresh,
    clearCache,
    hasData: () => Boolean(cachedData)
  };
})();