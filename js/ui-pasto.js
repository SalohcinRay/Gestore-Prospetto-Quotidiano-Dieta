(function () {
  "use strict";

  const {
    NUTRIENT_SPECS,
    MEAL_TYPES,
    getTodayIsoLocal,
    loadNutrientiList,
    findMonthlyDaySlot,
    loadRisultatiData,
    loadMonthlyDayMeals
  } = window.GPQD_READER;
  const guard = window.GPQD_GUARD;

  const CHART_COLORS = {
    energia: "#1e5aa8",
    grassi: "#d97706",
    saturi: "#b45309",
    carboidrati: "#2e7d32",
    zuccheri: "#65a30d",
    fibre: "#0f766e",
    proteine: "#9333ea",
    sale: "#dc2626"
  };

  let foodsCatalog = [];
  let selectedFood = null;
  let selectedMealType = "Prz";
  let isBusy = false;
  let showFlashFn = null;
  let onMealSavedFn = null;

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

  function setStatusMessage(text, type) {
    const box = document.getElementById("pasto-feedback-box");
    if (!box) return;
    if (!text) {
      box.classList.add("hidden");
      box.textContent = "";
      return;
    }
    box.textContent = text;
    box.className = "pasto-feedback-box " + (type || "info");
  }

  function updatePreview() {
    const previewBox = document.getElementById("pasto-preview-box");
    const qtyInput = document.getElementById("pasto-qty-input");
    const btnSubmit = document.getElementById("btn-pasto-submit");
    if (!previewBox) return;

    const qty = guard.parseDecimalNumber(qtyInput ? qtyInput.value : "");
    const valid = Boolean(selectedFood && Number.isFinite(qty) && qty > 0 && selectedMealType);

    if (btnSubmit) {
      btnSubmit.disabled = !valid || isBusy;
    }

    if (!selectedFood || !Number.isFinite(qty) || qty <= 0) {
      previewBox.classList.add("hidden");
      previewBox.textContent = "";
      return;
    }

    const r = qty / 100;
    const kcal = round2(selectedFood.energia * r);
    const gras = round2(selectedFood.grassi * r);
    const carb = round2(selectedFood.carboidrati * r);
    const prot = round2(selectedFood.proteine * r);

    previewBox.textContent =
      "Anteprima porzione: " +
      fmtNum(kcal, 1) +
      " kcal | G: " +
      fmtNum(gras, 1) +
      "g | C: " +
      fmtNum(carb, 1) +
      "g | P: " +
      fmtNum(prot, 1) +
      "g";
    previewBox.classList.remove("hidden");
  }

  function renderMealTypeButtons() {
    const wrap = document.getElementById("pasto-types-grid");
    if (!wrap) return;
    wrap.textContent = "";

    for (let i = 0; i < MEAL_TYPES.length; i++) {
      const t = MEAL_TYPES[i];
      const btn = createEl(
        "button",
        "w2k-btn pasto-type-btn meal-btn-" + t + (selectedMealType === t ? " active" : ""),
        t
      );
      btn.type = "button";
      btn.addEventListener("click", () => {
        selectedMealType = t;
        renderMealTypeButtons();
        updatePreview();
      });
      wrap.appendChild(btn);
    }
  }

  function selectFood(food) {
    selectedFood = food;
    const searchInput = document.getElementById("pasto-search-input");
    const qtyInput = document.getElementById("pasto-qty-input");
    const dropdown = document.getElementById("pasto-search-results");
    const noteBox = document.getElementById("pasto-selected-note");

    if (searchInput) searchInput.value = food.nome;
    if (qtyInput) {
      qtyInput.value = food.quantitaTipica > 0 ? String(food.quantitaTipica) : "";
    }
    if (dropdown) dropdown.classList.add("hidden");

    if (noteBox) {
      if (food.nota) {
        noteBox.textContent =
          "Nota: " +
          food.nota +
          (food.quantitaTipica > 0
            ? " (quantit\u00e0 tipica: " + fmtNum(food.quantitaTipica, 1) + " g/ml)"
            : "");
        noteBox.classList.remove("hidden");
      } else if (food.quantitaTipica > 0) {
        noteBox.textContent = "Quantit\u00e0 tipica: " + fmtNum(food.quantitaTipica, 1) + " g/ml";
        noteBox.classList.remove("hidden");
      } else {
        noteBox.classList.add("hidden");
      }
    }

    updatePreview();
  }

  function renderSearchDropdown(query) {
    const dropdown = document.getElementById("pasto-search-results");
    if (!dropdown) return;

    const q = String(query || "").trim().toLowerCase();
    dropdown.textContent = "";

    if (!q || !foodsCatalog.length) {
      dropdown.classList.add("hidden");
      return;
    }

    const matches = foodsCatalog
      .filter((f) => f.nome.toLowerCase().includes(q))
      .slice(0, 25);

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

      btn.addEventListener("click", () => selectFood(food));
      dropdown.appendChild(btn);
    }

    dropdown.classList.remove("hidden");
  }

  function openConfirmModal(summaryLines, onConfirm) {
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

    // Sostituisce i pulsanti per evitare listener duplicati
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

  async function handlePrepareWrite() {
    if (isBusy || guard.isWriting()) return;

    const dateInput = document.getElementById("pasto-date-input");
    const qtyInput = document.getElementById("pasto-qty-input");
    const btnSubmit = document.getElementById("btn-pasto-submit");

    const isoDate = dateInput ? dateInput.value : "";
    const qty = guard.parseDecimalNumber(qtyInput ? qtyInput.value : "");

    if (!isoDate) {
      setStatusMessage("Seleziona una data valida.", "error");
      return;
    }
    if (!selectedFood) {
      setStatusMessage("Seleziona un alimento dall'elenco di Nutrienti.", "error");
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      setStatusMessage("Inserisci una quantit\u00e0 valida (es. 80 oppure 12,5).", "error");
      return;
    }

    isBusy = true;
    if (btnSubmit) btnSubmit.disabled = true;
    setStatusMessage("Verifica foglio mensile e colonna libera in corso...", "info");

    try {
      const slot = await findMonthlyDaySlot(isoDate);

      if (!slot.sheetExists) {
        setStatusMessage(
          "Il foglio mensile '" + slot.sheetName + "' non esiste ancora nel documento.",
          "error"
        );
        return;
      }

      if (!slot.dateFound) {
        setStatusMessage(
          "Data " + isoDate + " non trovata nella colonna A del foglio '" + slot.sheetName + "'.",
          "error"
        );
        return;
      }

      if (slot.isFull) {
        setStatusMessage(
          "Tutte le 25 colonne (B-Z) del giorno " + slot.dateLabel + " sono gi\u00e0 piene!",
          "error"
        );
        return;
      }

      setStatusMessage("", "info");

      const targetRange =
        slot.sheetName +
        "!" +
        slot.firstFreeColLetter +
        (slot.dateRow - 1) +
        ":" +
        slot.firstFreeColLetter +
        (slot.dateRow + 1);

      const lines = [
        { label: "Foglio:", value: slot.sheetName },
        { label: "Giorno:", value: slot.dateLabel + " (occupati: " + slot.usedCount + "/25)" },
        { label: "Celle di destinazione:", value: targetRange },
        { label: "Tipologia:", value: selectedMealType },
        { label: "Alimento:", value: selectedFood.nome },
        { label: "Quantit\u00e0:", value: fmtNum(qty, 2) + " g/ml" }
      ];

      openConfirmModal(lines, async () => {
        try {
          await guard.writeMeal({
            sheetName: slot.sheetName,
            dateRow: slot.dateRow,
            colLetter: slot.firstFreeColLetter,
            mealType: selectedMealType,
            foodName: selectedFood.nome,
            quantity: qty
          });

          setStatusMessage(
            "Pasto salvato con successo in " +
              targetRange +
              " (" +
              selectedFood.nome +
              ", " +
              fmtNum(qty, 2) +
              " g).",
            "success"
          );
          if (showFlashFn) showFlashFn("Pasto salvato!");

          // Pulisce alimento e quantita per il prossimo inserimento
          selectedFood = null;
          const searchInput = document.getElementById("pasto-search-input");
          const noteBox = document.getElementById("pasto-selected-note");
          if (searchInput) searchInput.value = "";
          if (qtyInput) qtyInput.value = "";
          if (noteBox) noteBox.classList.add("hidden");
          updatePreview();

          if (onMealSavedFn) onMealSavedFn();
          refreshDayOverview();
        } catch (writeErr) {
          setStatusMessage("Salvataggio fallito: " + writeErr.message, "error");
        }
      });
    } catch (err) {
      setStatusMessage("Errore controllo foglio: " + err.message, "error");
    } finally {
      isBusy = false;
      updatePreview();
    }
  }

  function renderDayOverviewTable(dayObj) {
    const wrap = document.getElementById("pasto-day-table-wrap");
    if (!wrap) return;
    wrap.textContent = "";

    if (!dayObj) {
      wrap.appendChild(
        createEl("div", "sim-empty-msg", "Nessun dato in Risultati per questa data.")
      );
      return;
    }

    const table = createEl("table", "ris-table");
    const thead = document.createElement("thead");
    const trH = document.createElement("tr");
    trH.appendChild(createEl("th", null, "Nutriente"));
    for (let t = 0; t < MEAL_TYPES.length; t++) {
      trH.appendChild(createEl("th", "meal-th-" + MEAL_TYPES[t], MEAL_TYPES[t]));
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
        tr.appendChild(createEl("td", "meal-td-" + MEAL_TYPES[t], fmtNum(m[MEAL_TYPES[t]], 1)));
      }
      tr.appendChild(createEl("td", null, fmtNum(m.tot, 2)));
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    wrap.appendChild(table);
  }

  function renderDayLimitsChart(dayObj, idealLimits) {
    const chartBox = document.getElementById("pasto-day-chart");
    if (!chartBox) return;
    chartBox.textContent = "";

    if (!dayObj || !idealLimits) return;

    for (let i = 0; i < NUTRIENT_SPECS.length; i++) {
      const spec = NUTRIENT_SPECS[i];
      const val = dayObj.metrics[spec.key] ? dayObj.metrics[spec.key].tot : 0;
      const limit = idealLimits[spec.key] || 0;
      const color = CHART_COLORS[spec.key] || "#0a246a";

      const row = createEl("div", "pasto-chart-row");
      const hdr = createEl("div", "pasto-chart-hdr");
      hdr.appendChild(createEl("span", null, spec.label));

      const isOver = limit > 0 && val > limit;
      const pctText = limit > 0 ? " (" + fmtNum((val / limit) * 100, 0) + "%)" : "";
      const valStr = fmtNum(val, 1) + " / " + (limit > 0 ? fmtNum(limit, 1) : "-") + pctText;
      hdr.appendChild(createEl("span", "pasto-chart-vals" + (isOver ? " over" : ""), valStr));
      row.appendChild(hdr);

      const track = createEl("div", "pasto-chart-track");
      track.style.setProperty("--bar-color", color);

      if (limit > 0) {
        const scaleMax = Math.max(limit, val);
        const limitWidthPct = (limit / scaleMax) * 100;
        const fillWidthPct = (Math.min(val, limit) / scaleMax) * 100;

        const fillEl = createEl("div", "pasto-chart-fill");
        fillEl.style.width = fillWidthPct.toFixed(2) + "%";
        track.appendChild(fillEl);

        if (isOver) {
          const excessWidthPct = ((val - limit) / scaleMax) * 100;
          const excessEl = createEl("div", "pasto-chart-excess");
          excessEl.style.left = limitWidthPct.toFixed(2) + "%";
          excessEl.style.width = excessWidthPct.toFixed(2) + "%";
          track.appendChild(excessEl);
        }

        const limitBox = createEl("div", "pasto-chart-limit-box");
        limitBox.style.width = limitWidthPct.toFixed(2) + "%";
        track.appendChild(limitBox);
      }

      row.appendChild(track);
      chartBox.appendChild(row);
    }
  }

  let editMealState = null;

  function renderEditMealTypes() {
    const grid = document.getElementById("edit-meal-types-grid");
    if (!grid || !editMealState) return;
    grid.textContent = "";

    for (let i = 0; i < MEAL_TYPES.length; i++) {
      const t = MEAL_TYPES[i];
      const btn = createEl(
        "button",
        "w2k-btn pasto-type-btn meal-btn-" + t + (editMealState.tipo === t ? " active" : ""),
        t
      );
      btn.type = "button";
      btn.addEventListener("click", () => {
        editMealState.tipo = t;
        renderEditMealTypes();
      });
      grid.appendChild(btn);
    }
  }

  function renderEditMealDropdown(query) {
    const dropdown = document.getElementById("edit-meal-search-results");
    const searchInput = document.getElementById("edit-meal-search-input");
    if (!dropdown) return;

    const q = String(query || "").trim().toLowerCase();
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
      btn.appendChild(
        createEl("span", "sim-search-item-meta", fmtNum(food.energia, 0) + " kcal")
      );
      btn.addEventListener("click", () => {
        if (editMealState) editMealState.nome = food.nome;
        if (searchInput) searchInput.value = food.nome;
        dropdown.classList.add("hidden");
      });
      dropdown.appendChild(btn);
    }
    dropdown.classList.remove("hidden");
  }

  function openEditMealModal(mealsInfo, mealItem) {
    const modal = document.getElementById("edit-meal-modal");
    const metaEl = document.getElementById("edit-meal-meta");
    const searchInput = document.getElementById("edit-meal-search-input");
    const qtyInput = document.getElementById("edit-meal-qty-input");
    const dropdown = document.getElementById("edit-meal-search-results");
    const errBox = document.getElementById("edit-meal-error");
    if (!modal) return;

    editMealState = {
      sheetName: mealsInfo.sheetName,
      dateRow: mealsInfo.dateRow,
      dateLabel: mealsInfo.dateLabel,
      colLetter: mealItem.colLetter,
      tipo: MEAL_TYPES.includes(mealItem.tipo) ? mealItem.tipo : "Prz",
      nome: mealItem.nome || ""
    };

    if (metaEl) {
      metaEl.textContent =
        mealsInfo.dateLabel +
        " | Cella: " +
        mealsInfo.sheetName +
        "!" +
        mealItem.colLetter +
        (mealsInfo.dateRow - 1) +
        ":" +
        mealItem.colLetter +
        (mealsInfo.dateRow + 1);
    }
    if (searchInput) searchInput.value = editMealState.nome;
    if (qtyInput) {
      qtyInput.value =
        Number.isFinite(mealItem.qty) && mealItem.qty > 0
          ? String(mealItem.qty).replace(".", ",")
          : "";
    }
    if (dropdown) dropdown.classList.add("hidden");
    if (errBox) errBox.textContent = "";

    renderEditMealTypes();
    modal.classList.remove("hidden");
  }

  function renderDayMealsVertical(mealsInfo) {
    const listBox = document.getElementById("pasto-day-meals-list");
    if (!listBox) return;
    listBox.textContent = "";

    if (!mealsInfo || !mealsInfo.meals || !mealsInfo.meals.length) {
      listBox.appendChild(
        createEl("div", "sim-empty-msg", "Nessun pasto registrato in questa data.")
      );
      return;
    }

    for (let i = 0; i < mealsInfo.meals.length; i++) {
      const m = mealsInfo.meals[i];
      const rowClass = m.tipo ? " meal-row-" + m.tipo : "";
      const tagClass = m.tipo ? " meal-tag-" + m.tipo : "";
      const line = createEl("div", "pasto-meal-line" + rowClass);
      line.appendChild(createEl("span", "pasto-meal-type-tag" + tagClass, m.tipo || "-"));
      line.appendChild(createEl("span", "pasto-meal-desc", m.nome || "-"));
      line.appendChild(createEl("span", "pasto-meal-qty", fmtNum(m.qty, 1) + " g"));
      line.appendChild(createEl("span", "pasto-meal-kcal", fmtNum(m.kcal, 0) + " kcal"));
      line.addEventListener("click", () => openEditMealModal(mealsInfo, m));
      listBox.appendChild(line);
    }
  }

  async function refreshDayOverview() {
    const dateInput = document.getElementById("pasto-date-input");
    const titleEl = document.getElementById("pasto-day-title");
    const isoDate = dateInput ? dateInput.value : getTodayIsoLocal();
    if (!isoDate) return;

    if (titleEl) titleEl.textContent = "Totale di giornata (" + isoDate + ")";

    try {
      const [risData, mealsInfo] = await Promise.all([
        loadRisultatiData(),
        loadMonthlyDayMeals(isoDate)
      ]);

	const dayObj =
        risData && risData.dayRows
          ? risData.dayRows.find((d) => d.dateInfo && d.dateInfo.isoDate === isoDate)
          : null;

      if (titleEl && dayObj && dayObj.dateInfo) {
        titleEl.textContent = "Totale: " + dayObj.dateInfo.raw;
      }

      renderDayOverviewTable(dayObj);
      renderDayLimitsChart(dayObj, risData ? risData.idealLimits : null);
      renderDayMealsVertical(mealsInfo);
    } catch (_) {}
  }

  async function refreshFoods(showToastFn) {
    const statusEl = document.getElementById("pasto-foods-status");
    if (statusEl) statusEl.textContent = "Caricamento Nutrienti...";
    try {
      foodsCatalog = await loadNutrientiList();
      if (statusEl) statusEl.textContent = "Alimenti pronti: " + foodsCatalog.length;
      if (showToastFn) showToastFn("Alimenti aggiornati");
    } catch (err) {
      if (statusEl) statusEl.textContent = "Errore: " + err.message;
    }
  }

  function init(options = {}) {
    showFlashFn = options.showFlash || null;
    onMealSavedFn = options.onMealSaved || null;

    const dateInput = document.getElementById("pasto-date-input");
    const searchInput = document.getElementById("pasto-search-input");
    const qtyInput = document.getElementById("pasto-qty-input");
    const btnSubmit = document.getElementById("btn-pasto-submit");
    const btnReload = document.getElementById("btn-pasto-reload");
    const btnDayRefresh = document.getElementById("btn-pasto-day-refresh");

    if (dateInput && !dateInput.value) {
      dateInput.value = getTodayIsoLocal();
    }

    if (dateInput) {
      dateInput.addEventListener("change", refreshDayOverview);
    }

    renderMealTypeButtons();

    if (searchInput) {
      searchInput.addEventListener("input", () => {
        selectedFood = null;
        const noteBox = document.getElementById("pasto-selected-note");
        if (noteBox) noteBox.classList.add("hidden");
        renderSearchDropdown(searchInput.value);

		const editModal = document.getElementById("edit-meal-modal");
		const editSearchInput = document.getElementById("edit-meal-search-input");
		const editQtyInput = document.getElementById("edit-meal-qty-input");
		const editErrBox = document.getElementById("edit-meal-error");
		const btnEditCancel = document.getElementById("btn-edit-meal-cancel");
		const btnEditSave = document.getElementById("btn-edit-meal-save");
		const btnEditDelete = document.getElementById("btn-edit-meal-delete");

		if (editSearchInput) {
		  editSearchInput.addEventListener("input", () => {
			if (editMealState) editMealState.nome = editSearchInput.value.trim();
			renderEditMealDropdown(editSearchInput.value);
		  });
		}

		if (btnEditCancel) {
		  btnEditCancel.addEventListener("click", () => {
			if (editModal) editModal.classList.add("hidden");
		  });
		}

		if (btnEditSave) {
		  btnEditSave.addEventListener("click", async () => {
			if (!editMealState || guard.isWriting()) return;
			const nome = editSearchInput ? editSearchInput.value.trim() : "";
			const qty = guard.parseDecimalNumber(editQtyInput ? editQtyInput.value : "");
			if (!nome) {
			  if (editErrBox) editErrBox.textContent = "Inserisci o scegli un alimento.";
			  return;
			}
			if (!Number.isFinite(qty) || qty <= 0) {
			  if (editErrBox) editErrBox.textContent = "Inserisci una quantit\u00e0 valida.";
			  return;
			}

			btnEditSave.disabled = true;
			if (btnEditDelete) btnEditDelete.disabled = true;
			btnEditSave.textContent = "Salvataggio...";
			if (editErrBox) editErrBox.textContent = "";

			try {
			  await guard.updateMealCell({
				sheetName: editMealState.sheetName,
				dateRow: editMealState.dateRow,
				colLetter: editMealState.colLetter,
				mealType: editMealState.tipo,
				foodName: nome,
				quantity: qty
			  });
			  if (editModal) editModal.classList.add("hidden");
			  if (showFlashFn) showFlashFn("Pasto aggiornato!");
			  if (onMealSavedFn) onMealSavedFn();
			  refreshDayOverview();
			} catch (err) {
			  if (editErrBox) editErrBox.textContent = "Errore: " + err.message;
			} finally {
			  btnEditSave.disabled = false;
			  if (btnEditDelete) btnEditDelete.disabled = false;
			  btnEditSave.textContent = "Salva";
			}
		  });
		}

		if (btnEditDelete) {
		  btnEditDelete.addEventListener("click", async () => {
			if (!editMealState || guard.isWriting()) return;
			btnEditDelete.disabled = true;
			if (btnEditSave) btnEditSave.disabled = true;
			if (editErrBox) editErrBox.textContent = "";

			try {
			  await guard.deleteMealCell({
				sheetName: editMealState.sheetName,
				dateRow: editMealState.dateRow,
				colLetter: editMealState.colLetter
			  });
			  if (editModal) editModal.classList.add("hidden");
			  if (showFlashFn) showFlashFn("Riga eliminata!");
			  if (onMealSavedFn) onMealSavedFn();
			  refreshDayOverview();
			} catch (err) {
			  if (editErrBox) editErrBox.textContent = "Errore: " + err.message;
			} finally {
			  btnEditDelete.disabled = false;
			  if (btnEditSave) btnEditSave.disabled = false;
			}
		  });
		}

        updatePreview();
      });
    }

    if (qtyInput) {
      qtyInput.addEventListener("input", updatePreview);
    }

    if (btnSubmit) {
      btnSubmit.addEventListener("click", handlePrepareWrite);
    }

    if (btnReload) {
      btnReload.addEventListener("click", () => refreshFoods(showFlashFn));
    }

    if (btnDayRefresh) {
      btnDayRefresh.addEventListener("click", refreshDayOverview);
    }

    updatePreview();
  }

  function clearCatalog() {
    foodsCatalog = [];
    selectedFood = null;
    const statusEl = document.getElementById("pasto-foods-status");
    if (statusEl) statusEl.textContent = "Alimenti: non caricati";
    updatePreview();
  }

  window.GPQD_UI_PASTO = {
    init,
    refreshFoods,
    refreshDayOverview,
    clearCatalog,
    hasFoods: () => foodsCatalog.length > 0
  };
})();