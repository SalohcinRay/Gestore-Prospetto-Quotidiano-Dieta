# Gestore Prospetto Quotidiano Dieta (PWA)

Web App progressiva (PWA) mobile-first in stile Windows 2000 per consultare e aggiornare da smartphone il foglio Google Sheets **Prospetto quotidiano dieta** tramite Google Sheets API v4 (senza server intermedi: tutto gira nel browser).

## Funzionalità

1. **Nutrienti**
   - Inserimento di nuovi alimenti nel foglio `Nutrienti` (colonne `A:K`, righe `3:300`) con controllo duplicati e limite riga 300.
   - Ricerca di alimenti esistenti (`Cerca`) con popolamento automatico dei campi e aggiornamento diretto della riga memorizzata (`Aggiorna`).
   - Calcolo live delle percentuali caloriche (`Grassi/Saturi * 900 / kcal`, `Carbo/Zuccheri/Proteine * 400 / kcal`) e somma macro con indicatore cromatico (`< 95%`, `95–100%`, `> 100%`).
   - Riepilogo stato collegamento foglio.

2. **Inserisci (Pasti)**
   - Inserimento rapido di pasti nei fogli mensili (`Nov26`, `Dic26`, `Gen27`, ...).
   - Data predefinita su oggi, scelta tipologia (`Clz`, `Prz`, `Cen`, `Ser`, `Out`, `Acd`), ricerca alimento da `Nutrienti` con precompilazione della quantità tipica e supporto ai decimali con la virgola.
   - Avviso automatico se il foglio del mese non esiste o se tutte le 25 colonne (`B:Z`) del giorno sono occupate.

3. **Risultati**
   - Lettura del foglio `Risultati` tramite etichette in colonna `A` (indipendente dal numero di riga): sezioni `Generale`, `no MPC`, `MPC` e riepilogo mensile calcolato nell'app fino a ieri.
   - Vista `Riepilogo e Macro`, vista `Per Pasto` (con i colori del foglio) e vista `Giornaliero` con dettaglio modale.
   - Modifica della colonna `BG` (Attività Fisica: solo `Sì` o `No`) dal dettaglio del giorno.

4. **Simula**
   - Simulazione pasti in sola lettura con ricerca rapida da `Nutrienti`, totali e percentuali su due righe.
   - Modalità `Confronta` a schermo intero con due elenchi indipendenti (*Pasto di Piero* e *Pasto di Gianni*).

## Sicurezza delle scritture

Tutte le operazioni di scrittura passano esclusivamente dal modulo `js/sheets-guard.js`, che applica:
- **Whitelist rigorosa degli intervalli:** ammessi solo `FoglioMensile!{B-Z}{r-1}:{B-Z}{r+1}`, `Nutrienti!A{r}:K{r}` (`3 <= r <= 300`) e `Risultati!BG{r}` (`r >= 2`).
- **Rilettura preventiva** delle celle di destinazione prima di ogni `PUT`.
- **Finestra di conferma modale** con foglio e celle esatte prima di scrivere.
- **Scrittura `RAW`** con conversione dei decimali con la virgola in numeri nativi e blocco del doppio invio.

## Struttura dei file

- `index.html` — Struttura dell'interfaccia e modali.
- `manifest.webmanifest` — Configurazione PWA installabile.
- `sw.js` — Service Worker per caching shell e aggiornamenti versione.
- `css/style.css` — Stile Windows 2000 mobile-first.
- `js/config.js` — Chiavi `localStorage` e utility ID foglio.
- `js/auth.js` — Autenticazione Google Identity Services (OAuth 2.0).
- `js/sheets-reader.js` — Tutte le letture da Google Sheets API v4.
- `js/sheets-guard.js` — Unico modulo autorizzato alle scritture `PUT`.
- `js/ui-alimento.js` — Logica scheda Nutrienti.
- `js/ui-pasto.js` — Logica scheda Inserisci.
- `js/ui-risultati.js` — Logica scheda Risultati e modifica `BG`.
- `js/ui-simulazione.js` — Logica scheda Simula.
- `js/app.js` — Inizializzazione, navigazione e stato sessione.

## Installazione su smartphone

- **Android (Chrome):** aprire la pagina GitHub Pages, toccare `?` ? **Installa app**.
- **iOS (Safari):** aprire la pagina, toccare **Condividi** ? **Aggiungi alla schermata Home**.

## Aggiornamento versione

Per forzare l'aggiornamento sui dispositivi dopo una modifica, incrementare il numero di versione in:
1. `sw.js` (`CACHE_NAME = "gpqd-shell-vXX"`)
2. `index.html` (badge `#status-bar-version` e query `?v=XX` su CSS/JS)