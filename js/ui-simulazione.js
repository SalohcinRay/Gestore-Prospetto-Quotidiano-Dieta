(function () {
  "use strict";

  const { STORAGE_PREFIX } = window.GPQD_CONFIG;
  const {
    MEAL_TYPES,
    getTodayIsoLocal,
    loadNutrientiList,
    findMonthlyDaySlot
  } = window.GPQD_READER;
  const guard = window.GPQD_GUARD;

  const SIM_STORAGE_KEY = STORAGE_PREFIX + "sim_state";

  const MACRO_COLS = [
    { key: "energia", short: "Kcal", hasPct: false, dec: 0 },
    { key: "grassi", short: "Gras", hasPct: true, dec: 1 },
    { key: "saturi", short: "Sat", hasPct: true, dec: 1 },
    { key: "carboidrati", short: "Carb", hasPct: true, dec: 1 },
    { key: "zuccheri", short: "Zucc", hasPct: true, dec: 1 },
    { key: "fibre", short: "Fib", hasPct: false, dec: 1 },
    { key: "proteine", short: "Prot", hasPct: true, dec: 1 },
    { key: "sale", short: "Sale", hasPct: false, dec: 1 }
  ];

  let foodsCatalog = [];
  let compareMode = false;
  let lists = { A: [], B: [] };
  let selectedFoodByKey = { A: null, B: null };
  let isLoading = false;
  let showFlashFn = null;
  let onMealsImportedFn = null;

  // Stato modale "Importa come..."
  let importListKey = "A";
  let importMealType = "Prz";
  let importSlotData = null;

  function round2(num) {
    return Math.round((num + Number.EPSILON) * 100) / 100;
  }

  function fmtNum(val, decimals) {
    if (val === null || val === undefined || !Number.isFinite(val)) return "-";
    const d = decimals !== undefined ? decimals : 1;
    return val.toLocaleString("it-IT", {
      minimumFractionDigits: 0,
      maximumFractionDigits: d
    });
  }

  function createEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = text;
    return el;
  }

  function saveState() {
    try {
      localStorage.setItem(
        SIM_STORAGE_KEY,
        JSON.stringify({
          compareMode,
          lists
        })
      );
    } catch (_) {}
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(SIM_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.lists) {
        lists.A = Array.isArray(parsed.lists.A) ? parsed.lists.A : [];
        lists.B = Array.isArray(parsed.lists.B) ? parsed.lists.B : [];
      }
      compareMode = Boolean(parsed && parsed.compareMode);
    } catch (_) {}
  }

  function findFoodByName(nome) {
    const target = String(nome || "").trim().toLowerCase();
    for (let i = 0; i < foodsCatalog.length; i++) {
      if (foodsCatalog[i].nome.toLowerCase() === target) {
        return foodsCatalog[i];
      }
    }
    return null;
  }

  function computeListTotals(items) {
    const totals = {
      energia: 0,
      grassi: 0,
      saturi: 0,
      carboidrati: 0,
      zuccheri: 0,
      fibre: 0,
      proteine: 0,
      sale: 0
    };

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const qty = Number(item.qty) || 0;
      if (qty <= 0) continue;
      const food = findFoodByName(item.nome) || item.snapshot;
      if (!food) continue;

      const ratio = qty / 100;
      totals.energia += food.energia * ratio;
      totals.grassi += food.grassi * ratio;
      totals.saturi += food.saturi * ratio;
      totals.carboidrati += food.carboidrati * ratio;
      totals.zuccheri += food.zuccheri * ratio;
      totals.fibre += food.fibre * ratio;
      totals.proteine += food.proteine * ratio;
      totals.sale += food.sale * ratio;
    }

    for (let i = 0; i < MACRO_COLS.length; i++) {
      const k = MACRO_COLS[i].key;
      totals[k] = round2(totals[k]);
    }

    const kcal = totals.energia;
    const pcts = {
      energia: null,
      grassi: kcal > 0 ? round2((totals.grassi * 900) / kcal) : 0,
      saturi: kcal > 0 ? round2((totals.saturi * 900) / kcal) : 0,
      carboidrati: kcal > 0 ? round2((totals.carboidrati * 400) / kcal) : 0,
      zuccheri: kcal > 0 ? round2((totals.zuccheri * 400) / kcal) : 0,
      fibre: null,
      proteine: kcal > 0 ? round2((totals.proteine * 400) / kcal) : 0,
      sale: null
    };

    return { totals, pcts };
  }

  function getValidImportItems(listKey) {
    return (lists[listKey] || []).filter((it) => Number(it.qty) > 0);
  }

  function formatTargetCellsLabel(sheetName, dateRow, cols) {
    if (!cols.length) return "-";
    let contiguous = true;
    for (let i = 1; i < cols.length; i++) {
      if (cols[i].charCodeAt(0) !== cols[i - 1].charCodeAt(0) + 1) {
        contiguous = false;
        break;
      }
    }
    if (contiguous) {
      return (
        sheetName +
        "!" +
        cols[0] +
        (dateRow - 1) +
        ":" +
        cols[cols.length - 1] +
        (dateRow + 1)
      );
    }
    return cols
      .map((c) => sheetName + "!" + c + (dateRow - 1) + ":" + c + (dateRow + 1))
      .join(", ");
  }

  function appendSummaryRow(container, label, value) {
    const row = createEl("div", "diag-row");
    row.appendChild(createEl("strong", null, label + " "));
    row.appendChild(document.createTextNode(value));
    container.appendChild(row);
  }

  function renderImportTypesGrid() {
    const grid = document.getElementById("import-sim-types-grid");
    if (!grid) return;
    grid.textContent = "";

    for (let i = 0; i < MEAL_TYPES.length; i++) {
      const t = MEAL_TYPES[i];
      const btn = createEl(
        "button",
        "w2k-btn pasto-type-btn meal-btn-" + t + (importMealType === t ? " active" : ""),
        t
      );
      btn.type = "button";
      btn.addEventListener("click", () => {
        importMealType = t;
        renderImportTypesGrid();
        renderImportSummaryBox();
      });
      grid.appendChild(btn);
    }
  }

  function renderImportSummaryBox() {
    const summaryBox = document.getElementById("import-sim-summary");
    const errBox = document.getElementById("import-sim-error");
    const okBtn = document.getElementById("btn-import-sim-ok");
    if (!summaryBox || !errBox || !okBtn) return;

    const validItems = getValidImportItems(importListKey);
    const totalQty = round2(validItems.reduce((acc, it) => acc + Number(it.qty), 0));

    summaryBox.textContent = "";
    errBox.textContent = "";
    okBtn.disabled = true;

    if (!validItems.length) {
      errBox.textContent = "Nessun alimento con quantit\u00e0 valida da importare.";
      return;
    }

    if (!importSlotData) {
      summaryBox.appendChild(createEl("div", "diag-row", "Verifica foglio mensile in corso..."));
      return;
    }

    if (importSlotData.error) {
      errBox.textContent = importSlotData.error;
      return;
    }

    if (!importSlotData.sheetExists) {
      errBox.textContent =
        "Il foglio mensile '" + importSlotData.sheetName + "' non esiste nel documento.";
      return;
    }

    if (!importSlotData.dateFound) {
      errBox.textContent =
        "Data non trovata nella colonna A del foglio '" + importSlotData.sheetName + "'.";
      return;
    }

    const freeCols = importSlotData.freeColLetters || [];
    if (freeCols.length < validItems.length) {
      errBox.textContent =
        "Spazio insufficiente: servono " +
        validItems.length +
        " colonne libere, ma ne restano solo " +
        freeCols.length +
        " su 25.";
      return;
    }

    const targetCols = freeCols.slice(0, validItems.length);
    const targetRangeLabel = formatTargetCellsLabel(
      importSlotData.sheetName,
      importSlotData.dateRow,
      targetCols
    );

    appendSummaryRow(summaryBox, "Foglio:", importSlotData.sheetName);
    appendSummaryRow(
      summaryBox,
      "Giorno:",
      importSlotData.dateLabel + " (occupati: " + importSlotData.usedCount + "/25)"
    );
    appendSummaryRow(summaryBox, "Tipologia:", importMealType);
    appendSummaryRow(summaryBox, "Celle di destinazione:", targetRangeLabel);
    appendSummaryRow(
      summaryBox,
      "Alimenti (" + validItems.length + "):",
      validItems.map((it) => it.nome + " (" + fmtNum(Number(it.qty), 2) + " g)").join(", ")
    );
    appendSummaryRow(summaryBox, "Quantit\u00e0 totale:", fmtNum(totalQty, 2) + " g/ml");

    okBtn.disabled = false;
  }

  async function refreshImportSlot() {
    const dateInput = document.getElementById("import-sim-date");
    const isoDate = dateInput ? dateInput.value : "";
    importSlotData = null;
    renderImportSummaryBox();

    if (!isoDate) {
      importSlotData = { error: "Seleziona una data valida." };
      renderImportSummaryBox();
      return;
    }

    try {
      importSlotData = await findMonthlyDaySlot(isoDate);
    } catch (err) {
      importSlotData = { error: "Errore lettura foglio: " + err.message };
    }
    renderImportSummaryBox();
  }

  function openImportModal(listKey) {
    const validItems = getValidImportItems(listKey);
    if (!validItems.length) {
      if (showFlashFn) showFlashFn("Aggiungi almeno un alimento prima di importare");
      return;
    }

    importListKey = listKey;
    const modal = document.getElementById("import-sim-modal");
    const title = document.getElementById("import-sim-title");
    const dateInput = document.getElementById("import-sim-date");

    if (title) {
      const label =
        listKey === "A"
          ? compareMode
            ? "Piero"
            : "Proposta di pasto"
          : "Gianni";
      title.textContent = "Importa da " + label;
    }
    if (dateInput) {
      dateInput.value = getTodayIsoLocal();
    }

    renderImportTypesGrid();
    if (modal) modal.classList.remove("hidden");
    refreshImportSlot();
  }

  function renderPanel(listKey) {
    const panel = document.getElementById(listKey === "A" ? "sim-panel-a" : "sim-panel-b");
    if (!panel) return;

    panel.textContent = "";

    // 1. Intestazione pannello
    const header = createEl("div", "sim-panel-header");
    const titleText =
      listKey === "A"
        ? compareMode
          ? "Piero"
          : "Proposta di pasto"
        : "Gianni";
    header.appendChild(createEl("h3", "sim-panel-title", titleText));

    const headerBtns = createEl("div", "sim-top-btns");

    const importBtn = createEl("button", "w2k-btn sim-tiny-btn btn-primary-w2k", "Importa come...");
    importBtn.type = "button";
    importBtn.disabled = getValidImportItems(listKey).length === 0;
    importBtn.addEventListener("click", () => openImportModal(listKey));
    headerBtns.appendChild(importBtn);

    const clearBtn = createEl("button", "w2k-btn sim-tiny-btn", "Svuota");
    clearBtn.type = "button";
    clearBtn.addEventListener("click", () => {
      lists[listKey] = [];
      saveState();
      renderPanel(listKey);
    });
    headerBtns.appendChild(clearBtn);

    header.appendChild(headerBtns);
    panel.appendChild(header);

    // 2. Barra aggiunta alimento compatta
    const addRow = createEl("div", "sim-add-row");

    const searchWrap = createEl("div", "sim-search-wrap");
    const searchInput = createEl("input", "modal-input sim-search-input");
    searchInput.type = "text";
    searchInput.placeholder = "Cerca alimento...";
    searchInput.autocomplete = "off";
    searchInput.spellcheck = false;

    const dropdown = createEl("div", "sim-search-results hidden");
    searchWrap.appendChild(searchInput);
    searchWrap.appendChild(dropdown);
    addRow.appendChild(searchWrap);

    const qtyInput = createEl("input", "modal-input sim-qty-input");
    qtyInput.type = "number";
    qtyInput.min = "0";
    qtyInput.step = "any";
    qtyInput.placeholder = "g";
    addRow.appendChild(qtyInput);

    const addBtn = createEl("button", "w2k-btn btn-primary-w2k sim-add-btn", "+");
    addBtn.type = "button";
    addBtn.title = "Aggiungi";
    addBtn.disabled = true;
    addRow.appendChild(addBtn);

    panel.appendChild(addRow);

    const noteBox = createEl("div", "sim-selected-note hidden");
    panel.appendChild(noteBox);

    searchInput.addEventListener("input", () => {
      selectedFoodByKey[listKey] = null;
      addBtn.disabled = true;
      noteBox.classList.add("hidden");

      const q = searchInput.value.trim().toLowerCase();
      dropdown.textContent = "";
      if (!q || !foodsCatalog.length) {
        dropdown.classList.add("hidden");
        return;
      }

      const matches = foodsCatalog
        .filter((f) => f.nome.toLowerCase().includes(q))
        .slice(0, 20);

      if (!matches.length) {
        dropdown.classList.add("hidden");
        return;
      }

      for (let i = 0; i < matches.length; i++) {
        const food = matches[i];
        const btn = createEl("button", "sim-search-item");
        btn.type = "button";
        btn.appendChild(createEl("span", "sim-search-item-name", food.nome));
        const meta =
          fmtNum(food.energia, 0) +
          " kcal" +
          (food.quantitaTipica > 0 ? " | " + fmtNum(food.quantitaTipica, 0) + "g" : "");
        btn.appendChild(createEl("span", "sim-search-item-meta", meta));

        btn.addEventListener("click", () => {
          selectedFoodByKey[listKey] = food;
          searchInput.value = food.nome;
          qtyInput.value = food.quantitaTipica > 0 ? String(food.quantitaTipica) : "100";
          dropdown.classList.add("hidden");
          addBtn.disabled = false;

          if (food.nota) {
            noteBox.textContent =
              "Nota: " +
              food.nota +
              (food.quantitaTipica > 0
                ? " (tip: " + fmtNum(food.quantitaTipica, 1) + " g)"
                : "");
            noteBox.classList.remove("hidden");
          } else {
            noteBox.classList.add("hidden");
          }
        });

        dropdown.appendChild(btn);
      }

      dropdown.classList.remove("hidden");
    });

    addBtn.addEventListener("click", () => {
      const food = selectedFoodByKey[listKey];
      if (!food) return;
      const qty = Number(qtyInput.value);
      if (!Number.isFinite(qty) || qty <= 0) {
        if (showFlashFn) showFlashFn("Inserisci una quantit\u00e0 valida");
        return;
      }

      lists[listKey].push({
        nome: food.nome,
        qty: round2(qty),
        snapshot: {
          energia: food.energia,
          grassi: food.grassi,
          saturi: food.saturi,
          carboidrati: food.carboidrati,
          zuccheri: food.zuccheri,
          fibre: food.fibre,
          proteine: food.proteine,
          sale: food.sale
        }
      });

      selectedFoodByKey[listKey] = null;
      saveState();
      renderPanel(listKey);
    });

    // 3. Elenco alimenti inseriti
    const itemsBox = createEl("div", "sim-items-container");
    const items = lists[listKey];
    if (!items.length) {
      itemsBox.appendChild(createEl("div", "sim-empty-msg", "Nessun alimento inserito."));
    } else {
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const food = findFoodByName(item.nome) || item.snapshot;
        const kcal = food ? round2((food.energia * (Number(item.qty) || 0)) / 100) : 0;

        const row = createEl("div", "sim-item-row");
        row.appendChild(createEl("span", "sim-item-name", item.nome));
        row.appendChild(createEl("span", "sim-item-kcal", fmtNum(kcal, 0) + " kcal"));

        const qtyEdit = createEl("input", "sim-item-qty-edit");
        qtyEdit.type = "number";
        qtyEdit.min = "0";
        qtyEdit.step = "any";
        qtyEdit.value = String(item.qty);
        qtyEdit.addEventListener("change", () => {
          const val = Number(qtyEdit.value);
          items[i].qty = Number.isFinite(val) && val >= 0 ? val : 0;
          saveState();
          renderPanel(listKey);
        });
        row.appendChild(qtyEdit);

        const delBtn = createEl("button", "w2k-btn sim-item-del-btn", "X");
        delBtn.type = "button";
        delBtn.addEventListener("click", () => {
          items.splice(i, 1);
          saveState();
          renderPanel(listKey);
        });
        row.appendChild(delBtn);

        itemsBox.appendChild(row);
      }
    }
    panel.appendChild(itemsBox);

    // 4. Prospetto compatto su 2 righe: Riga 1 (Kcal + grammi), Riga 2 (%)
    const res = computeListTotals(items);
    const table = createEl("table", "sim-macro-table");

    const thead = document.createElement("thead");
    const trH = document.createElement("tr");
    for (let c = 0; c < MACRO_COLS.length; c++) {
      trH.appendChild(createEl("th", null, MACRO_COLS[c].short));
    }
    thead.appendChild(trH);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");

    const trVals = createEl("tr", "sim-row-vals");
    for (let c = 0; c < MACRO_COLS.length; c++) {
      const col = MACRO_COLS[c];
      trVals.appendChild(createEl("td", null, fmtNum(res.totals[col.key], col.dec)));
    }
    tbody.appendChild(trVals);

    const trPcts = createEl("tr", "sim-row-pcts");
    for (let c = 0; c < MACRO_COLS.length; c++) {
      const col = MACRO_COLS[c];
      const txt = col.hasPct ? fmtNum(res.pcts[col.key], 1) + "%" : "-";
      trPcts.appendChild(createEl("td", null, txt));
    }
    tbody.appendChild(trPcts);

    table.appendChild(tbody);
    panel.appendChild(table);
  }

  function renderAll() {
    const statusEl = document.getElementById("sim-foods-status");
    const btnCompare = document.getElementById("btn-sim-compare");
    const panelB = document.getElementById("sim-panel-b");

    if (statusEl) {
      statusEl.textContent = foodsCatalog.length
        ? "Alimenti caricati: " + foodsCatalog.length
        : "Alimenti: non caricati";
    }

    if (btnCompare) {
      btnCompare.textContent = compareMode ? "Chiudi Confronto" : "Confronta";
    }

    renderPanel("A");

    if (panelB) {
      panelB.classList.toggle("hidden", !compareMode);
      if (compareMode) {
        renderPanel("B");
      }
    }
  }

  async function refreshFoods(showToastFn) {
    if (isLoading) return;
    const statusEl = document.getElementById("sim-foods-status");
    if (statusEl) statusEl.textContent = "Caricamento Nutrienti...";

    isLoading = true;
    try {
      foodsCatalog = await loadNutrientiList();
      renderAll();
      if (showToastFn) showToastFn("Alimenti aggiornati (" + foodsCatalog.length + ")");
    } catch (err) {
      if (statusEl) statusEl.textContent = "Errore: " + err.message;
    } finally {
      isLoading = false;
    }
  }

  function init(options = {}) {
    showFlashFn = options.showFlash || null;
    onMealsImportedFn = options.onMealsImported || null;
    loadState();

    const reloadBtn = document.getElementById("btn-sim-reload");
    const compareBtn = document.getElementById("btn-sim-compare");
    const importDateInput = document.getElementById("import-sim-date");
    const importCancelBtn = document.getElementById("btn-import-sim-cancel");
    const importOkBtn = document.getElementById("btn-import-sim-ok");
    const importModal = document.getElementById("import-sim-modal");

    if (reloadBtn) {
      reloadBtn.addEventListener("click", () => {
        refreshFoods(showFlashFn);
      });
    }

    if (compareBtn) {
      compareBtn.addEventListener("click", () => {
        compareMode = !compareMode;
        saveState();
        renderAll();
      });
    }

    if (importDateInput) {
      importDateInput.addEventListener("change", refreshImportSlot);
    }

    if (importCancelBtn) {
      importCancelBtn.addEventListener("click", () => {
        if (importModal) importModal.classList.add("hidden");
      });
    }

    if (importOkBtn) {
      importOkBtn.addEventListener("click", async () => {
        if (guard.isWriting() || !importSlotData || !importSlotData.dateFound) return;
        const validItems = getValidImportItems(importListKey);
        const freeCols = importSlotData.freeColLetters || [];
        if (!validItems.length || freeCols.length < validItems.length) return;

        const targetCols = freeCols.slice(0, validItems.length);
        const errBox = document.getElementById("import-sim-error");

        importOkBtn.disabled = true;
        if (importCancelBtn) importCancelBtn.disabled = true;
        importOkBtn.textContent = "Salvataggio...";
        if (errBox) errBox.textContent = "";

        try {
          await guard.writeMealsBatch({
            sheetName: importSlotData.sheetName,
            dateRow: importSlotData.dateRow,
            mealType: importMealType,
            items: validItems,
            targetCols
          });

          if (importModal) importModal.classList.add("hidden");
          if (showFlashFn) {
            showFlashFn("Importati " + validItems.length + " alimenti in " + importSlotData.sheetName);
          }
          if (onMealsImportedFn) onMealsImportedFn();
        } catch (err) {
          if (errBox) errBox.textContent = "Salvataggio fallito: " + err.message;
        } finally {
          importOkBtn.disabled = false;
          if (importCancelBtn) importCancelBtn.disabled = false;
          importOkBtn.textContent = "Conferma e Scrivi";
        }
      });
    }

    renderAll();
  }

  function clearCatalog() {
    foodsCatalog = [];
    renderAll();
  }

  window.GPQD_UI_SIMULAZIONE = {
    init,
    refreshFoods,
    clearCatalog,
    hasFoods: () => foodsCatalog.length > 0
  };
})();