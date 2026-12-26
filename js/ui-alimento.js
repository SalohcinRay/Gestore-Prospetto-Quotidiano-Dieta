(function () {
  "use strict";

  const { loadNutrientiList } = window.GPQD_READER;
  const guard = window.GPQD_GUARD;

  let isBusy = false;
  let editingRow = null;
  let editingOriginalName = "";
  let showFlashFn = null;
  let onFoodSavedFn = null;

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

  function fmtForInput(val) {
    if (val === null || val === undefined || !Number.isFinite(val)) return "";
    return String(val).replace(".", ",");
  }

  function createEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = text;
    return el;
  }

  function setFeedback(text, type) {
    const box = document.getElementById("alim-feedback-box");
    if (!box) return;
    if (!text) {
      box.classList.add("hidden");
      box.textContent = "";
      return;
    }
    box.textContent = text;
    box.className = "pasto-feedback-box " + (type || "info");
  }

  function getFieldVal(id) {
    const el = document.getElementById(id);
    return el ? el.value.trim() : "";
  }

  function setFieldVal(id, val) {
    const el = document.getElementById(id);
    if (el) el.value = val;
  }

  function parseOptionalZero(raw) {
    if (raw === "") return 0;
    return guard.parseDecimalNumber(raw);
  }

  function updateModeUI() {
    const btnSubmit = document.getElementById("btn-alim-submit");
    const badge = document.getElementById("alim-mode-indicator");

    if (editingRow !== null) {
      if (btnSubmit) {
        btnSubmit.textContent = "Aggiorna";
        btnSubmit.classList.remove("btn-primary-w2k");
        btnSubmit.classList.add("btn-update-w2k");
      }
      if (badge) {
        badge.textContent = "Modifica riga " + editingRow;
        badge.classList.add("editing");
      }
    } else {
      if (btnSubmit) {
        btnSubmit.textContent = "Aggiungi";
        btnSubmit.classList.remove("btn-update-w2k");
        btnSubmit.classList.add("btn-primary-w2k");
      }
      if (badge) {
        badge.textContent = "Nuovo inserimento";
        badge.classList.remove("editing");
      }
    }
  }

  function updatePercentagesAndButton() {
    const btnSubmit = document.getElementById("btn-alim-submit");
    const elGras = document.getElementById("alim-pct-grassi");
    const elSat = document.getElementById("alim-pct-saturi");
    const elCarb = document.getElementById("alim-pct-carboidrati");
    const elZucc = document.getElementById("alim-pct-zuccheri");
    const elProt = document.getElementById("alim-pct-proteine");
    const elSum = document.getElementById("alim-pct-sum");

    const nome = getFieldVal("alim-nome");
    const kcal = guard.parseDecimalNumber(getFieldVal("alim-energia"));
    const gras = parseOptionalZero(getFieldVal("alim-grassi"));
    const sat = parseOptionalZero(getFieldVal("alim-saturi"));
    const carb = parseOptionalZero(getFieldVal("alim-carboidrati"));
    const zucc = parseOptionalZero(getFieldVal("alim-zuccheri"));
    const fib = parseOptionalZero(getFieldVal("alim-fibre"));
    const prot = parseOptionalZero(getFieldVal("alim-proteine"));
    const sale = parseOptionalZero(getFieldVal("alim-sale"));

    const allNumsValid = [kcal, gras, sat, carb, zucc, fib, prot, sale].every(
      (n) => Number.isFinite(n) && n >= 0
    );

    if (btnSubmit) {
      btnSubmit.disabled = !(nome && allNumsValid) || isBusy;
    }

    if (!Number.isFinite(kcal) || kcal <= 0) {
      if (elGras) elGras.textContent = "-";
      if (elSat) elSat.textContent = "-";
      if (elCarb) elCarb.textContent = "-";
      if (elZucc) elZucc.textContent = "-";
      if (elProt) elProt.textContent = "-";
      if (elSum) {
        elSum.textContent = "-";
        elSum.className = "alim-pct-sum";
      }
      return;
    }

    const pGras = round2((gras * 900) / kcal);
    const pSat = round2((sat * 900) / kcal);
    const pCarb = round2((carb * 400) / kcal);
    const pZucc = round2((zucc * 400) / kcal);
    const pProt = round2((prot * 400) / kcal);
    const pSum = round2(pGras + pCarb + pProt);

    if (elGras) elGras.textContent = fmtNum(pGras, 1) + "%";
    if (elSat) elSat.textContent = fmtNum(pSat, 1) + "%";
    if (elCarb) elCarb.textContent = fmtNum(pCarb, 1) + "%";
    if (elZucc) elZucc.textContent = fmtNum(pZucc, 1) + "%";
    if (elProt) elProt.textContent = fmtNum(pProt, 1) + "%";

    if (elSum) {
      elSum.textContent = fmtNum(pSum, 1) + "%";
      if (pSum < 95) {
        elSum.className = "alim-pct-sum sum-low";
      } else if (pSum <= 100) {
        elSum.className = "alim-pct-sum sum-ok";
      } else {
        elSum.className = "alim-pct-sum sum-high";
      }
    }
  }

  function populateFromFood(food) {
    editingRow = food.sheetRow;
    editingOriginalName = food.nome;

    setFieldVal("alim-nome", food.nome);
    setFieldVal("alim-energia", fmtForInput(food.energia));
    setFieldVal("alim-grassi", fmtForInput(food.grassi));
    setFieldVal("alim-saturi", fmtForInput(food.saturi));
    setFieldVal("alim-carboidrati", fmtForInput(food.carboidrati));
    setFieldVal("alim-zuccheri", fmtForInput(food.zuccheri));
    setFieldVal("alim-fibre", fmtForInput(food.fibre));
    setFieldVal("alim-proteine", fmtForInput(food.proteine));
    setFieldVal("alim-sale", fmtForInput(food.sale));
    setFieldVal("alim-qtipica", food.quantitaTipica > 0 ? fmtForInput(food.quantitaTipica) : "");
    setFieldVal("alim-nota", food.nota || "");

    const dropdown = document.getElementById("alim-search-results");
    if (dropdown) dropdown.classList.add("hidden");

    updateModeUI();
    updatePercentagesAndButton();
    setFeedback("Caricato '" + food.nome + "' (riga " + food.sheetRow + ").", "info");
  }

  function clearForm() {
    editingRow = null;
    editingOriginalName = "";

    const ids = [
      "alim-nome",
      "alim-energia",
      "alim-grassi",
      "alim-saturi",
      "alim-carboidrati",
      "alim-zuccheri",
      "alim-fibre",
      "alim-proteine",
      "alim-sale",
      "alim-qtipica",
      "alim-nota"
    ];
    for (let i = 0; i < ids.length; i++) {
      setFieldVal(ids[i], "");
    }

    const dropdown = document.getElementById("alim-search-results");
    if (dropdown) {
      dropdown.textContent = "";
      dropdown.classList.add("hidden");
    }

    updateModeUI();
    updatePercentagesAndButton();
  }

  async function handleSearch() {
    if (isBusy) return;
    const query = getFieldVal("alim-nome");
    const dropdown = document.getElementById("alim-search-results");
    if (dropdown) {
      dropdown.textContent = "";
      dropdown.classList.add("hidden");
    }

    if (!query) {
      setFeedback("Scrivi una descrizione da cercare in Nutrienti.", "error");
      return;
    }

    isBusy = true;
    setFeedback("Ricerca in Nutrienti...", "info");

    try {
      const foods = await loadNutrientiList();
      const qLower = query.toLowerCase();

      // 1. Cerca corrispondenza esatta
      const exact = foods.find((f) => f.nome.toLowerCase() === qLower);
      if (exact) {
        populateFromFood(exact);
        return;
      }

      // 2. Cerca corrispondenze parziali
      const partials = foods.filter((f) => f.nome.toLowerCase().includes(qLower)).slice(0, 20);
      if (partials.length === 1) {
        populateFromFood(partials[0]);
        return;
      }

      if (partials.length > 1 && dropdown) {
        setFeedback("Trovati " + partials.length + " alimenti: scegli dall'elenco.", "info");
        for (let i = 0; i < partials.length; i++) {
          const food = partials[i];
          const btn = createEl("button", "sim-search-item");
          btn.type = "button";
          btn.appendChild(createEl("span", "sim-search-item-name", food.nome));
          btn.appendChild(
            createEl("span", "sim-search-item-meta", fmtNum(food.energia, 0) + " kcal")
          );
          btn.addEventListener("click", () => populateFromFood(food));
          dropdown.appendChild(btn);
        }
        dropdown.classList.remove("hidden");
        return;
      }

      setFeedback("Nessun alimento trovato per '" + query + "'.", "error");
    } catch (err) {
      setFeedback("Errore durante la ricerca: " + err.message, "error");
    } finally {
      isBusy = false;
      updatePercentagesAndButton();
    }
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

  async function handleSubmit() {
    if (isBusy || guard.isWriting()) return;

    const nome = getFieldVal("alim-nome");
    const energia = guard.parseDecimalNumber(getFieldVal("alim-energia"));
    const grassi = parseOptionalZero(getFieldVal("alim-grassi"));
    const saturi = parseOptionalZero(getFieldVal("alim-saturi"));
    const carboidrati = parseOptionalZero(getFieldVal("alim-carboidrati"));
    const zuccheri = parseOptionalZero(getFieldVal("alim-zuccheri"));
    const fibre = parseOptionalZero(getFieldVal("alim-fibre"));
    const proteine = parseOptionalZero(getFieldVal("alim-proteine"));
    const sale = parseOptionalZero(getFieldVal("alim-sale"));
    const qTipRaw = getFieldVal("alim-qtipica");
    const nota = getFieldVal("alim-nota");

    if (!nome) {
      setFeedback("Inserisci la descrizione dell'alimento.", "error");
      return;
    }
    if (!Number.isFinite(energia) || energia < 0) {
      setFeedback("Inserisci un valore valido per Energia (kcal).", "error");
      return;
    }
    if (qTipRaw !== "") {
      const qTest = guard.parseDecimalNumber(qTipRaw);
      if (!Number.isFinite(qTest) || qTest < 0) {
        setFeedback("La quantit\u00e0 tipica non e un numero valido.", "error");
        return;
      }
    }

    // RAMO 1: AGGIORNA RIGA MEMORIZZATA (senza cercare per descrizione)
    if (editingRow !== null) {
      const targetRow = editingRow;
      const targetRange = "Nutrienti!A" + targetRow + ":K" + targetRow;

      const lines = [
        { label: "Operazione:", value: "AGGIORNA riga memorizzata (" + targetRange + ")" },
        {
          label: "Descrizione:",
          value:
            editingOriginalName && editingOriginalName !== nome
              ? editingOriginalName + " -> " + nome
              : nome
        },
        { label: "Energia:", value: fmtNum(energia, 2) + " kcal" },
        { label: "Grassi / Saturi:", value: fmtNum(grassi, 2) + " g / " + fmtNum(saturi, 2) + " g" },
        { label: "Carbo / Zuccheri:", value: fmtNum(carboidrati, 2) + " g / " + fmtNum(zuccheri, 2) + " g" },
        { label: "Fibre / Proteine / Sale:", value: fmtNum(fibre, 2) + " g / " + fmtNum(proteine, 2) + " g / " + fmtNum(sale, 2) + " g" },
        {
		          label: "Quantit\u00e0 tipica:",
		          value:
		            qTipRaw !== ""
		              ? fmtNum(guard.parseDecimalNumber(qTipRaw), 2) + " g"
		              : "(vuoto)"
        },
        { label: "Note:", value: nota || "(vuoto)" }
      ];

      openConfirmModal(lines, async () => {
        try {
          await guard.updateNutrientRow({
            targetRow,
            nome,
            energia,
            grassi,
            saturi,
            carboidrati,
            zuccheri,
            fibre,
            proteine,
            sale,
            quantitaTipica: qTipRaw,
            nota
          });

          clearForm();
          setFeedback(
            "Riga " + targetRow + " ('" + nome + "') aggiornata con successo.",
            "success"
          );
          if (showFlashFn) showFlashFn("Alimento aggiornato!");
          if (onFoodSavedFn) onFoodSavedFn();
        } catch (writeErr) {
          setFeedback("Aggiornamento fallito: " + writeErr.message, "error");
        }
      });
      return;
    }

    // RAMO 2: AGGIUNGI NUOVO ALIMENTO
    isBusy = true;
    updatePercentagesAndButton();
    setFeedback("Verifica duplicati e prima riga libera su Nutrienti...", "info");

    try {
      const check = await guard.prepareNutrientWrite(nome);

      if (check.duplicate) {
        setFeedback(
          "Attenzione: '" + nome + "' esiste gia (riga " + check.duplicateRow + "). Usa Cerca per aggiornarlo.",
          "error"
        );
        return;
      }

      if (check.isFull) {
        setFeedback(
          "Attenzione: il foglio Nutrienti ha raggiunto il limite massimo della riga 300!",
          "error"
        );
        return;
      }

      setFeedback("", "info");

      const targetRange = "Nutrienti!A" + check.targetRow + ":K" + check.targetRow;
      const lines = [
        { label: "Operazione:", value: "NUOVO alimento (" + targetRange + ")" },
        { label: "Descrizione:", value: nome },
        { label: "Energia:", value: fmtNum(energia, 2) + " kcal" },
        { label: "Grassi / Saturi:", value: fmtNum(grassi, 2) + " g / " + fmtNum(saturi, 2) + " g" },
        { label: "Carbo / Zuccheri:", value: fmtNum(carboidrati, 2) + " g / " + fmtNum(zuccheri, 2) + " g" },
        { label: "Fibre / Proteine / Sale:", value: fmtNum(fibre, 2) + " g / " + fmtNum(proteine, 2) + " g / " + fmtNum(sale, 2) + " g" },
        {
		          label: "Quantit\u00e0 tipica:",
		          value:
		            qTipRaw !== ""
		              ? fmtNum(guard.parseDecimalNumber(qTipRaw), 2) + " g"
		              : "(vuoto)"
        },
        { label: "Note:", value: nota || "(vuoto)" }
      ];

      openConfirmModal(lines, async () => {
        try {
          await guard.writeNutrient({
            targetRow: check.targetRow,
            nome,
            energia,
            grassi,
            saturi,
            carboidrati,
            zuccheri,
            fibre,
            proteine,
            sale,
            quantitaTipica: qTipRaw,
            nota
          });

          clearForm();
          setFeedback(
            "Alimento '" + nome + "' aggiunto con successo in " + targetRange + ".",
            "success"
          );
          if (showFlashFn) showFlashFn("Alimento aggiunto!");
          if (onFoodSavedFn) onFoodSavedFn();
        } catch (writeErr) {
          setFeedback("Salvataggio fallito: " + writeErr.message, "error");
        }
      });
    } catch (err) {
      setFeedback("Errore controllo Nutrienti: " + err.message, "error");
    } finally {
      isBusy = false;
      updatePercentagesAndButton();
    }
  }

  function init(options = {}) {
    showFlashFn = options.showFlash || null;
    onFoodSavedFn = options.onFoodSaved || null;

    const inputIds = [
      "alim-nome",
      "alim-energia",
      "alim-grassi",
      "alim-saturi",
      "alim-carboidrati",
      "alim-zuccheri",
      "alim-fibre",
      "alim-proteine",
      "alim-sale",
      "alim-qtipica",
      "alim-nota"
    ];

    for (let i = 0; i < inputIds.length; i++) {
      const el = document.getElementById(inputIds[i]);
      if (el) el.addEventListener("input", updatePercentagesAndButton);
    }

    const btnSearch = document.getElementById("btn-alim-search");
    if (btnSearch) {
      btnSearch.addEventListener("click", handleSearch);
    }

    const btnSubmit = document.getElementById("btn-alim-submit");
    if (btnSubmit) {
      btnSubmit.addEventListener("click", handleSubmit);
    }

    const btnReset = document.getElementById("btn-alim-reset");
    if (btnReset) {
      btnReset.addEventListener("click", () => {
        clearForm();
        setFeedback("", "info");
      });
    }

    updateModeUI();
    updatePercentagesAndButton();
  }

  window.GPQD_UI_ALIMENTO = {
    init
  };
})();