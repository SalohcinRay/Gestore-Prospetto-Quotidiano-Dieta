(function () {
  "use strict";

  const {
    MEAL_TYPES,
    getTodayIsoLocal,
    loadNutrientiList,
    findMonthlyDaySlot
  } = window.GPQD_READER;
  const guard = window.GPQD_GUARD;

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
            ? " (quantita tipica: " + fmtNum(food.quantitaTipica, 1) + " g/ml)"
            : "");
        noteBox.classList.remove("hidden");
      } else if (food.quantitaTipica > 0) {
        noteBox.textContent = "Quantita tipica: " + fmtNum(food.quantitaTipica, 1) + " g/ml";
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
      setStatusMessage("Inserisci una quantita valida (es. 80 oppure 12,5).", "error");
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
          "Tutte le 25 colonne (B-Z) del giorno " + slot.dateLabel + " sono gia piene!",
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
        { label: "Quantita:", value: fmtNum(qty, 2) + " g/ml" }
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
            "Pasto salvato con successo in " + targetRange + " (" + selectedFood.nome + ", " + fmtNum(qty, 2) + " g).",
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

    if (dateInput && !dateInput.value) {
      dateInput.value = getTodayIsoLocal();
    }

    renderMealTypeButtons();

    if (searchInput) {
      searchInput.addEventListener("input", () => {
        selectedFood = null;
        const noteBox = document.getElementById("pasto-selected-note");
        if (noteBox) noteBox.classList.add("hidden");
        renderSearchDropdown(searchInput.value);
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
    clearCatalog,
    hasFoods: () => foodsCatalog.length > 0
  };
})();