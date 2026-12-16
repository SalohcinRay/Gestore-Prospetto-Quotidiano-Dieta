(function () {
  "use strict";

  const { STORAGE_PREFIX } = window.GPQD_CONFIG;
  const { NUTRIENT_SPECS, loadNutrientiList } = window.GPQD_READER;

  const SIM_STORAGE_KEY = STORAGE_PREFIX + "sim_state";

  const PCT_COLS = [
    { key: "grassi", label: "Grassi" },
    { key: "saturi", label: "di cui saturi" },
    { key: "carboidrati", label: "Carboidrati" },
    { key: "zuccheri", label: "di cui zuccheri" },
    { key: "proteine", label: "Proteine" }
  ];

  let foodsCatalog = [];
  let selectedFood = null;
  let compareMode = false;
  let activeListKey = "A";
  let lists = { A: [], B: [] };
  let isLoading = false;

  function round2(num) {
    return Math.round((num + Number.EPSILON) * 100) / 100;
  }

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

  function saveState() {
    try {
      localStorage.setItem(
        SIM_STORAGE_KEY,
        JSON.stringify({
          compareMode,
          activeListKey,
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
      activeListKey = parsed && parsed.activeListKey === "B" ? "B" : "A";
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
    let totalGrams = 0;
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

      totalGrams += qty;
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

    for (let i = 0; i < NUTRIENT_SPECS.length; i++) {
      const k = NUTRIENT_SPECS[i].key;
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

    return {
      totalGrams: round2(totalGrams),
      totals,
      pcts
    };
  }

  function updateToolbarUI() {
    const statusEl = document.getElementById("sim-foods-status");
    const btnCompare = document.getElementById("btn-sim-compare");
    const targetBar = document.getElementById("sim-target-bar");
    const btnTabA = document.getElementById("btn-sim-tab-a");
    const btnTabB = document.getElementById("btn-sim-tab-b");
    const listTitle = document.getElementById("sim-list-title");

    if (statusEl) {
      statusEl.textContent = foodsCatalog.length
        ? "Alimenti caricati: " + foodsCatalog.length
        : "Alimenti: non caricati";
    }

    if (btnCompare) {
      btnCompare.classList.toggle("active-compare", compareMode);
      btnCompare.textContent = compareMode ? "Chiudi Confronto" : "Confronta";
    }

    if (targetBar) {
      targetBar.classList.toggle("hidden", !compareMode);
    }

    if (btnTabA && btnTabB) {
      btnTabA.classList.toggle("active", activeListKey === "A");
      btnTabB.classList.toggle("active", activeListKey === "B");
      btnTabA.textContent = "Elenco A (" + lists.A.length + ")";
      btnTabB.textContent = "Elenco B (" + lists.B.length + ")";
    }

    if (listTitle) {
      listTitle.textContent = compareMode
        ? "Elenco " + activeListKey
        : "Elenco Simulazione (" + lists.A.length + ")";
    }
  }

  function renderSearchDropdown(query) {
    const box = document.getElementById("sim-search-results");
    if (!box) return;

    const q = String(query || "").trim().toLowerCase();
    box.textContent = "";

    if (!q || !foodsCatalog.length) {
      box.classList.add("hidden");
      return;
    }

    const matches = foodsCatalog
      .filter((f) => f.nome.toLowerCase().includes(q))
      .slice(0, 25);

    if (!matches.length) {
      box.classList.add("hidden");
      return;
    }

    for (let i = 0; i < matches.length; i++) {
      const food = matches[i];
      const btn = createEl("button", "sim-search-item");
      btn.type = "button";

      btn.appendChild(createEl("span", "sim-search-item-name", food.nome));
      const metaText =
        fmtNum(food.energia, 0) +
        " kcal/100g" +
        (food.quantitaTipica > 0 ? " | tip: " + fmtNum(food.quantitaTipica, 0) + "g" : "");
      btn.appendChild(createEl("span", "sim-search-item-meta", metaText));

      btn.addEventListener("click", () => {
        selectFood(food);
      });
      box.appendChild(btn);
    }

    box.classList.remove("hidden");
  }

  function selectFood(food) {
    selectedFood = food;
    const searchInput = document.getElementById("sim-search-input");
    const qtyInput = document.getElementById("sim-qty-input");
    const noteBox = document.getElementById("sim-selected-note");
    const resultsBox = document.getElementById("sim-search-results");
    const addBtn = document.getElementById("btn-sim-add");

    if (searchInput) searchInput.value = food.nome;
    if (qtyInput) {
      qtyInput.value = food.quantitaTipica > 0 ? String(food.quantitaTipica) : "100";
    }
    if (resultsBox) resultsBox.classList.add("hidden");
    if (addBtn) addBtn.disabled = false;

    if (noteBox) {
      if (food.nota) {
        noteBox.textContent =
          "Nota: " +
          food.nota +
          (food.quantitaTipica > 0
            ? " (quantita tipica: " + fmtNum(food.quantitaTipica, 1) + " g/ml)"
            : "");
        noteBox.classList.remove("hidden");
      } else if (food.quantitaTipica > 0) {
        noteBox.textContent =
          "Quantita tipica: " + fmtNum(food.quantitaTipica, 1) + " g/ml";
        noteBox.classList.remove("hidden");
      } else {
        noteBox.classList.add("hidden");
      }
    }
  }

  function renderItemsList() {
    const container = document.getElementById("sim-items-container");
    if (!container) return;

    const currentKey = compareMode ? activeListKey : "A";
    const items = lists[currentKey];
    container.textContent = "";

    if (!items.length) {
      container.appendChild(
        createEl("div", "sim-empty-msg", "Nessun alimento inserito in questo elenco.")
      );
      return;
    }

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const food = findFoodByName(item.nome) || item.snapshot;
      const kcal = food ? round2((food.energia * (Number(item.qty) || 0)) / 100) : 0;

      const row = createEl("div", "sim-item-row");

      const info = createEl("div", "sim-item-info");
      info.appendChild(createEl("div", "sim-item-name", item.nome));
      info.appendChild(createEl("div", "sim-item-sub", fmtNum(kcal, 1) + " kcal"));
      row.appendChild(info);

      const qtyEdit = createEl("input", "sim-item-qty-edit");
      qtyEdit.type = "number";
      qtyEdit.min = "0";
      qtyEdit.step = "any";
      qtyEdit.value = String(item.qty);
      qtyEdit.addEventListener("change", () => {
        const val = Number(qtyEdit.value);
        items[i].qty = Number.isFinite(val) && val >= 0 ? val : 0;
        saveState();
        renderItemsList();
        renderResults();
      });
      row.appendChild(qtyEdit);

      row.appendChild(createEl("span", "sim-item-sub", "g"));

      const delBtn = createEl("button", "w2k-btn sim-item-del-btn", "X");
      delBtn.type = "button";
      delBtn.title = "Rimuovi";
      delBtn.addEventListener("click", () => {
        items.splice(i, 1);
        saveState();
        updateToolbarUI();
        renderItemsList();
        renderResults();
      });
      row.appendChild(delBtn);

      container.appendChild(row);
    }
  }

  function renderSingleResults(container, resA) {
    const kpiBox = createEl("div", "w2k-box");
    kpiBox.appendChild(createEl("h3", "section-title", "Riepilogo Simulazione"));

    const strip = createEl("div", "ris-kpi-strip");

    const c1 = createEl("div", "ris-kpi-cell");
    c1.appendChild(createEl("span", "ris-kpi-lbl", "Energia Totale"));
    c1.appendChild(createEl("span", "ris-kpi-val", fmtNum(resA.totals.energia, 1) + " kcal"));
    strip.appendChild(c1);

    const c2 = createEl("div", "ris-kpi-cell");
    c2.appendChild(createEl("span", "ris-kpi-lbl", "Peso Totale"));
    c2.appendChild(createEl("span", "ris-kpi-val", fmtNum(resA.totalGrams, 1) + " g"));
    strip.appendChild(c2);

    const c3 = createEl("div", "ris-kpi-cell");
    c3.appendChild(createEl("span", "ris-kpi-lbl", "Macro (G/C/P %)"));
    c3.appendChild(
      createEl(
        "span",
        "ris-kpi-val",
        fmtNum(resA.pcts.grassi, 0) +
          "/" +
          fmtNum(resA.pcts.carboidrati, 0) +
          "/" +
          fmtNum(resA.pcts.proteine, 0)
      )
    );
    strip.appendChild(c3);

    kpiBox.appendChild(strip);
    container.appendChild(kpiBox);

    const tableBox = createEl("div", "w2k-box");
    tableBox.appendChild(createEl("h3", "section-title", "Valori Nutrizionali e Percentuali"));

    const wrap = createEl("div", "ris-table-wrap");
    const table = createEl("table", "ris-table");
    const thead = document.createElement("thead");
    const trH = document.createElement("tr");
    trH.appendChild(createEl("th", null, "Nutriente"));
    trH.appendChild(createEl("th", null, "Totale"));
    trH.appendChild(createEl("th", null, "%"));
    thead.appendChild(trH);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    for (let i = 0; i < NUTRIENT_SPECS.length; i++) {
      const spec = NUTRIENT_SPECS[i];
      const tr = document.createElement("tr");
      tr.appendChild(createEl("td", null, spec.label + " (" + spec.unit + ")"));
      tr.appendChild(createEl("td", null, fmtNum(resA.totals[spec.key], 2)));
      tr.appendChild(
        createEl(
          "td",
          null,
          resA.pcts[spec.key] !== null ? fmtNum(resA.pcts[spec.key], 2) + "%" : "-"
        )
      );
      tbody.appendChild(tr);
    }

    table.appendChild(tbody);
    wrap.appendChild(table);
    tableBox.appendChild(wrap);
    container.appendChild(tableBox);
  }

  function renderCompareResults(container, resA, resB) {
    // FINESTRA 1: Grammi e Kcal
    const box1 = createEl("div", "w2k-box");
    box1.appendChild(createEl("h3", "section-title", "Confronto Kcal e Grammi (B rispetto ad A)"));

    const wrap1 = createEl("div", "ris-table-wrap");
    const table1 = createEl("table", "ris-table");
    const thead1 = document.createElement("thead");
    const trH1 = document.createElement("tr");
    const cols1 = ["Nutriente", "Elenco A", "Elenco B", "Diff (B-A)"];
    for (let c = 0; c < cols1.length; c++) {
      trH1.appendChild(createEl("th", null, cols1[c]));
    }
    thead1.appendChild(trH1);
    table1.appendChild(thead1);

    const tbody1 = document.createElement("tbody");

    const trW = document.createElement("tr");
    const diffW = round2(resB.totalGrams - resA.totalGrams);
    trW.appendChild(createEl("td", null, "Peso totale (g)"));
    trW.appendChild(createEl("td", null, fmtNum(resA.totalGrams, 1)));
    trW.appendChild(createEl("td", null, fmtNum(resB.totalGrams, 1)));
    trW.appendChild(createEl("td", null, fmtSigned(diffW, 1)));
    tbody1.appendChild(trW);

    for (let i = 0; i < NUTRIENT_SPECS.length; i++) {
      const spec = NUTRIENT_SPECS[i];
      const valA = resA.totals[spec.key];
      const valB = resB.totals[spec.key];
      const diff = round2(valB - valA);

      const tr = document.createElement("tr");
      tr.appendChild(createEl("td", null, spec.label + " (" + spec.unit + ")"));
      tr.appendChild(createEl("td", null, fmtNum(valA, 2)));
      tr.appendChild(createEl("td", null, fmtNum(valB, 2)));

      const diffClass = diff < 0 ? "val-pos" : diff > 0 ? "val-neg" : "";
      tr.appendChild(createEl("td", diffClass, fmtSigned(diff, 2)));
      tbody1.appendChild(tr);
    }

    table1.appendChild(tbody1);
    wrap1.appendChild(table1);
    box1.appendChild(wrap1);
    container.appendChild(box1);

    // FINESTRA 2: Percentuali in riga (Elenco A, Elenco B, Diff)
    const box2 = createEl("div", "w2k-box");
    box2.appendChild(createEl("h3", "section-title", "Confronto Percentuali (%)"));

    const wrap2 = createEl("div", "ris-table-wrap");
    const table2 = createEl("table", "ris-table");
    const thead2 = document.createElement("thead");
    const trH2 = document.createElement("tr");
    trH2.appendChild(createEl("th", null, "Elenco"));
    for (let p = 0; p < PCT_COLS.length; p++) {
      trH2.appendChild(createEl("th", null, PCT_COLS[p].label));
    }
    thead2.appendChild(trH2);
    table2.appendChild(thead2);

    const tbody2 = document.createElement("tbody");

    const trA = document.createElement("tr");
    trA.appendChild(createEl("td", null, "Elenco A"));
    for (let p = 0; p < PCT_COLS.length; p++) {
      trA.appendChild(createEl("td", null, fmtNum(resA.pcts[PCT_COLS[p].key], 2) + "%"));
    }
    tbody2.appendChild(trA);

    const trB = document.createElement("tr");
    trB.appendChild(createEl("td", null, "Elenco B"));
    for (let p = 0; p < PCT_COLS.length; p++) {
      trB.appendChild(createEl("td", null, fmtNum(resB.pcts[PCT_COLS[p].key], 2) + "%"));
    }
    tbody2.appendChild(trB);

    const trDiff = document.createElement("tr");
    trDiff.appendChild(createEl("td", null, "Diff (B-A)"));
    for (let p = 0; p < PCT_COLS.length; p++) {
      const k = PCT_COLS[p].key;
      const d = round2(resB.pcts[k] - resA.pcts[k]);
      trDiff.appendChild(createEl("td", null, fmtSigned(d, 2) + "%"));
    }
    tbody2.appendChild(trDiff);

    table2.appendChild(tbody2);
    wrap2.appendChild(table2);
    box2.appendChild(wrap2);
    container.appendChild(box2);
  }

  function renderResults() {
    const container = document.getElementById("sim-results-container");
    if (!container) return;
    container.textContent = "";

    const resA = computeListTotals(lists.A);
    if (compareMode) {
      const resB = computeListTotals(lists.B);
      renderCompareResults(container, resA, resB);
    } else {
      renderSingleResults(container, resA);
    }
  }

  async function refreshFoods(showToastFn) {
    if (isLoading) return;
    const statusEl = document.getElementById("sim-foods-status");
    if (statusEl) statusEl.textContent = "Caricamento Nutrienti...";

    isLoading = true;
    try {
      foodsCatalog = await loadNutrientiList();
      updateToolbarUI();
      renderItemsList();
      renderResults();
      if (showToastFn) showToastFn("Alimenti aggiornati (" + foodsCatalog.length + ")");
    } catch (err) {
      if (statusEl) statusEl.textContent = "Errore: " + err.message;
    } finally {
      isLoading = false;
    }
  }

  function init(options = {}) {
    loadState();

    const searchInput = document.getElementById("sim-search-input");
    const qtyInput = document.getElementById("sim-qty-input");
    const addBtn = document.getElementById("btn-sim-add");
    const clearBtn = document.getElementById("btn-sim-clear");
    const reloadBtn = document.getElementById("btn-sim-reload");
    const compareBtn = document.getElementById("btn-sim-compare");
    const tabABtn = document.getElementById("btn-sim-tab-a");
    const tabBBtn = document.getElementById("btn-sim-tab-b");
    const copyABBtn = document.getElementById("btn-sim-copy-ab");

    if (searchInput) {
      searchInput.addEventListener("input", () => {
        selectedFood = null;
        if (addBtn) addBtn.disabled = true;
        const noteBox = document.getElementById("sim-selected-note");
        if (noteBox) noteBox.classList.add("hidden");
        renderSearchDropdown(searchInput.value);
      });
    }

    if (addBtn) {
      addBtn.addEventListener("click", () => {
        if (!selectedFood) return;
        const qty = Number(qtyInput ? qtyInput.value : 0);
        if (!Number.isFinite(qty) || qty <= 0) {
          if (options.showFlash) options.showFlash("Inserisci una quantita valida");
          return;
        }

        const key = compareMode ? activeListKey : "A";
        lists[key].push({
          nome: selectedFood.nome,
          qty: round2(qty),
          snapshot: {
            energia: selectedFood.energia,
            grassi: selectedFood.grassi,
            saturi: selectedFood.saturi,
            carboidrati: selectedFood.carboidrati,
            zuccheri: selectedFood.zuccheri,
            fibre: selectedFood.fibre,
            proteine: selectedFood.proteine,
            sale: selectedFood.sale
          }
        });

        selectedFood = null;
        if (searchInput) searchInput.value = "";
        if (qtyInput) qtyInput.value = "";
        addBtn.disabled = true;
        const noteBox = document.getElementById("sim-selected-note");
        if (noteBox) noteBox.classList.add("hidden");

        saveState();
        updateToolbarUI();
        renderItemsList();
        renderResults();
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        const key = compareMode ? activeListKey : "A";
        lists[key] = [];
        saveState();
        updateToolbarUI();
        renderItemsList();
        renderResults();
      });
    }

    if (reloadBtn) {
      reloadBtn.addEventListener("click", () => {
        refreshFoods(options.showFlash);
      });
    }

    if (compareBtn) {
      compareBtn.addEventListener("click", () => {
        compareMode = !compareMode;
        if (!compareMode) activeListKey = "A";
        saveState();
        updateToolbarUI();
        renderItemsList();
        renderResults();
      });
    }

    if (tabABtn) {
      tabABtn.addEventListener("click", () => {
        activeListKey = "A";
        saveState();
        updateToolbarUI();
        renderItemsList();
      });
    }

    if (tabBBtn) {
      tabBBtn.addEventListener("click", () => {
        activeListKey = "B";
        saveState();
        updateToolbarUI();
        renderItemsList();
      });
    }

    if (copyABBtn) {
      copyABBtn.addEventListener("click", () => {
        lists.B = lists.A.map((item) => ({
          nome: item.nome,
          qty: item.qty,
          snapshot: item.snapshot ? Object.assign({}, item.snapshot) : null
        }));
        activeListKey = "B";
        saveState();
        updateToolbarUI();
        renderItemsList();
        renderResults();
        if (options.showFlash) options.showFlash("Elenco A copiato in B");
      });
    }

    updateToolbarUI();
    renderItemsList();
    renderResults();
  }

  function clearCatalog() {
    foodsCatalog = [];
    updateToolbarUI();
  }

  window.GPQD_UI_SIMULAZIONE = {
    init,
    refreshFoods,
    clearCatalog,
    hasFoods: () => foodsCatalog.length > 0
  };
})();