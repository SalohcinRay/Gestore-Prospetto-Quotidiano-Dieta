(function () {
  "use strict";

  const guard = window.GPQD_GUARD;

  let isBusy = false;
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

  function parseOptionalZero(raw) {
    if (raw === "") return 0;
    return guard.parseDecimalNumber(raw);
  }

  function updatePreview() {
    const previewBox = document.getElementById("alim-preview-box");
    const btnSubmit = document.getElementById("btn-alim-submit");
    if (!previewBox) return;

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
      previewBox.classList.add("hidden");
      previewBox.textContent = "";
      return;
    }

    const pGras = round2((gras * 900) / kcal);
    const pSat = round2((sat * 900) / kcal);
    const pCarb = round2((carb * 400) / kcal);
    const pZucc = round2((zucc * 400) / kcal);
    const pProt = round2((prot * 400) / kcal);

    previewBox.textContent =
      "% calcolate (L-P): Gras " +
      fmtNum(pGras, 1) +
      "% (Sat " +
      fmtNum(pSat, 1) +
      "%) | Carb " +
      fmtNum(pCarb, 1) +
      "% (Zucc " +
      fmtNum(pZucc, 1) +
      "%) | Prot " +
      fmtNum(pProt, 1) +
      "%";
    previewBox.classList.remove("hidden");
  }

  function clearForm() {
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
      const el = document.getElementById(ids[i]);
      if (el) el.value = "";
    }
    updatePreview();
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

  async function handlePrepareWrite() {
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
      setFeedback("Inserisci il nome dell'alimento.", "error");
      return;
    }
    if (!Number.isFinite(energia) || energia < 0) {
      setFeedback("Inserisci un valore valido per Energia (kcal).", "error");
      return;
    }
    if (qTipRaw !== "") {
      const qTest = guard.parseDecimalNumber(qTipRaw);
      if (!Number.isFinite(qTest) || qTest < 0) {
        setFeedback("La quantita tipica non e un numero valido.", "error");
        return;
      }
    }

    isBusy = true;
    updatePreview();
    setFeedback("Verifica duplicati e prima riga libera su Nutrienti...", "info");

    try {
      const check = await guard.prepareNutrientWrite(nome);

      if (check.duplicate) {
        setFeedback(
          "Attenzione: l'alimento '" + nome + "' esiste gia in Nutrienti (riga " + check.duplicateRow + ").",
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
        { label: "Destinazione:", value: targetRange },
        { label: "Nome (A):", value: nome },
        { label: "Energia (B):", value: fmtNum(energia, 2) + " kcal" },
        { label: "Grassi / Saturi (C-D):", value: fmtNum(grassi, 2) + " g / " + fmtNum(saturi, 2) + " g" },
        { label: "Carbo / Zuccheri (E-F):", value: fmtNum(carboidrati, 2) + " g / " + fmtNum(zuccheri, 2) + " g" },
        { label: "Fibre / Proteine / Sale (G-I):", value: fmtNum(fibre, 2) + " g / " + fmtNum(proteine, 2) + " g / " + fmtNum(sale, 2) + " g" },
        { label: "Quantita tipica (J):", value: qTipRaw !== "" ? qTipRaw + " g/ml" : "(vuoto)" },
        { label: "Nota (K):", value: nota || "(vuoto)" }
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

          setFeedback(
            "Alimento '" + nome + "' salvato con successo in " + targetRange + ".",
            "success"
          );
          if (showFlashFn) showFlashFn("Alimento salvato!");
          clearForm();
          if (onFoodSavedFn) onFoodSavedFn();
        } catch (writeErr) {
          setFeedback("Salvataggio fallito: " + writeErr.message, "error");
        }
      });
    } catch (err) {
      setFeedback("Errore controllo Nutrienti: " + err.message, "error");
    } finally {
      isBusy = false;
      updatePreview();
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
      if (el) el.addEventListener("input", updatePreview);
    }

    const btnSubmit = document.getElementById("btn-alim-submit");
    if (btnSubmit) {
      btnSubmit.addEventListener("click", handlePrepareWrite);
    }

    const btnReset = document.getElementById("btn-alim-reset");
    if (btnReset) {
      btnReset.addEventListener("click", () => {
        clearForm();
        setFeedback("", "info");
      });
    }

    updatePreview();
  }

  window.GPQD_UI_ALIMENTO = {
    init
  };
})();