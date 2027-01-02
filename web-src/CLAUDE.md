# Kuedro web: mappa per modifiche rapide

Il sorgente del gioco è solo `web-src/` (i percorsi qui sotto partono da lì). `web/` e `web_test/` sono le copie pubblicate dalla CI:
non si modificano a mano. La parte Unity del repository (Build/, TemplateData/, Data/, StreamingAssets/) si ignora sempre.
Rispondi in italiano; testi del gioco e commit in italiano, commenti nel codice in inglese.

Il codice è **TypeScript** in `src/*.ts` (strict, `tsconfig.json`). `npm run compile` lo traduce in `js/` (generata, ignorata da git: non modificarla); dev, test e build compilano da soli. `npm run typecheck` controlla solo i tipi. I test e le pagine importano i file compilati (`js/…js`). Tipi di three.js da `@types/three` (stessa versione di `vendor/`), helper DOM tipati in `src/dom.ts` (`$`, `find`, `kids`).

## Come indicare una modifica (per chi chiede)

Basta nominare una di queste cose, e si va dritti al punto:
- il **testo che vedi** (es. «Soluzione da giocare», «Pezzi già messi», «Aiuto», «Controlla»), oppure l'**id** dell'elemento qui sotto;
- la **pagina**: gioco (`index.html`), `viewer.html` (una soluzione in 3D), `pezzi.html` (i pezzi in 3D), `build.html` (crea una figura), `db.html` (il database), `stats.html` (i grafici della ricerca), `embed.js` (widget per altre pagine);
- il **modulo** del gioco (`src/app/`, tabella sotto) o la **sezione dei test** (es. «sfida»).

Esempio: «Nel dialogo Soluzione da giocare (`previewPanel`), il bottone `pvShuffle` deve…».

## File

| File | Cosa contiene |
|---|---|
| `index.html` | Tutta l'interfaccia del gioco (barra, menu figure, dialogo sfida, foto, impostazioni, vassoio) |
| `src/app.ts` + `src/app/` | Il gioco nel browser: `app.ts` è solo l'elenco dei moduli di `src/app/`, nell'ordine in cui si caricano. Tabella sotto |
| `src/game.ts` | Logica pura (Node, testata in `tests/game.test.mjs`): pezzi, 24 rotazioni, `Game`, `solve`, `countCovers`, `hintCandidates`, `findLayouts`, `partialProblem`, `challengeFrom`, hash e `countSql` per il database |
| `src/history.ts` | Annulla: `History` (la figura prima di ogni mossa; `begin`/`end` = un gesto solo, `join` = parte della mossa precedente), testata in `tests/history.test.mjs` |
| `src/photo.ts` | Riconoscimento da foto: omografia, celle, maschera pezzi, angoli, pose camera (`findCorners`, `fitOrbit`, `carve`, `analyse`) |
| `src/material.ts` | Legno: geometria dei pezzi con bordi arrotondati, texture faggio, colori (`parseColor`), logo Kuedro sul pezzo quadrato (`logoDecals`, gioco e viewer) e quanto brilla (`LOGO_SHINE`, anche per `/webTS`) |
| `src/light.ts` | La luce: `lighting(lampade)` scala e colora insieme tutte le luci di una scena (gioco, carte del vassoio, viewer), limiti in `LIGHT` |
| `src/celebrate.ts` | La festa a figura finita: fuochi d'artificio e coriandoli su un canvas, frase e sorpresa a caso (`SURPRISES`: arcobaleno, salto, giro; i pezzi la fanno in `app/piece-view.ts`, la festa in corso è in `app/party.ts`) |
| `src/reactions.ts` | La risposta del pezzo appena lasciato e controllato (`checkPutDown` in `app/put-down.ts`): `good` (saltello, ✓) se c'è ancora una soluzione, `bad` (scossa, ✗) se non ce n'è più; movimenti, durata e colori in `REACTIONS`, la esegue `PieceView.react`/`playReaction`, segno in `.reaction` (`css/style.css`); testata in `tests/reactions.test.mjs` |
| `src/visitor.ts` | **I visitatori** (oggi il gatto): animali che arrivano se il giocatore non fa mosse. Qui quello che hanno in comune, senza pagina (testata in `tests/visitor.test.mjs`): `Visitor` (come si muove e che cosa sa fare: `swipe` va fino al pezzo, lo annusa, lo raspa e lo colpisce, `groom`, `rest`, `pause`, `play`, `down`; dopo la modalità `stay` o `leave`), i pezzi spostati e rimessi (`scatter`, `push`, `repair`), la forma di un plugin (`VisitorPlugin`) e di una modalità (`VisitorMode`). Nel gioco: `app/visitor.ts` |
| `src/visitors/` | **Un plugin per animale**, una cartella ciascuno, elencati in `VISITORS` (`index.ts`, dice come aggiungerne; la sezione in ⚙ e i profili vengono da soli). `cat/`: `index.ts` (impostazioni, frasi, elenco delle modalità), `model.ts` (il corpo in 3D), `modes/` (**una modalità per file**). **Per dare al gatto una modalità nuova**: un file in `modes/` e il suo nome in `modes` di `cat/index.ts`; bottone in ⚙, `?catMode=id`, «A caso», profili e test vengono da soli |
| `src/plugin.ts`, `src/plugins.ts` | **I plugin** di ⚙: che cos'è un plugin (`Plugin`: nome, interruttore, opzioni `range`/`choice`/`toggle`, ognuna un'impostazione; `touch`: solo con uno schermo touch, `hasTouch` in `app/controls.ts`) e l'elenco (`PLUGINS`: gli animali di `VISITORS` e i due stick). Sezione in ⚙, valori ammessi, limiti e profili vengono da lì. **Plugin nuovo**: il suo `Plugin` in `PLUGINS`, le impostazioni in `SETTINGS` e il suo modulo in `src/app/` |
| `src/sticks.ts` | **I due stick**, senza pagina (testata in `tests/sticks.test.mjs`): il plugin (`STICKS`) e che cosa fa uno stick spinto (`Stick`: un passo subito, poi a ripetizione, più veloce se spinto di più; numeri in `PACE` e `PUSH`). Sullo schermo: `app/sticks.ts` |
| `src/i18n.ts`, `src/languages.ts`, `src/lang/` | **Le lingue del gioco** (italiano, inglese, francese, tedesco, spagnolo, cinese semplificato, coreano). Il testo italiano è la chiave e resta dov'è: nel codice `t("Testo con {n}", { n })` (frasi intere, mai pezzi incollati; nelle tabelle fatte prima di sapere la lingua `msg("…")`, e `t` quando si mostra), in `index.html` si traduce da solo (tranne dentro `translate="no"`). **Testo nuovo o cambiato**: la sua riga in ogni file di `src/lang/`; `npm test` (`tests/i18n.test.mjs`) dice quali mancano e quali avanzano. **Lingua nuova**: copia di `lang/en.ts` tradotta, bandiera in `textures/flags/`, riga in `LANGUAGES`; toglierne una: la sua riga. Scelta: `?lang=`, poi il menu (`kuedro.lang` in `localStorage`), poi il browser, altrimenti inglese. Le altre pagine e la parte admin restano in italiano |
| `src/analytics.ts`, `src/play-log.ts`, `src/consent.ts` | **Le statistiche di come si gioca** (Google Analytics; guida, eventi e rapporti in [ANALYTICS.md](ANALYTICS.md)). `analytics.ts`: l'ID (`MEASUREMENT_ID`; vuoto = tutto spento; dopo ogni modifica alle impostazioni di `gtag` riprovare con lo script vero: Google può ignorarle), dove valgono (`idFor`: solo `/web` e `/webTS`), lo script di Google solo dopo il sì; `play-log.ts`: gli eventi di una partita, senza pagina (testata in `tests/play-log.test.mjs`); `consent.ts`: la risposta, per 6 mesi (`ABOUT`: da alzare se si manda qualcosa di nuovo). **Un evento o un dato nuovo** va in `play-log.ts` e in ANALYTICS.md, e se dice qualcosa di diverso anche nell'informativa (`stats` in `src/privacy/`) |
| `privacy.html`, `src/privacy-page.ts`, `src/privacy/`, `css/privacy.css` | **«Privacy e cookie»** (`/web/privacy.html`), nelle sette lingue, con «Cancella i dati salvati» (`clearAsk`). `facts.ts`: il titolare e il contatto (`CONTROLLER`), la data (`UPDATED`), che cosa resta nel browser (`KEPT`), i link; un file di testo per lingua, con la forma di `it.ts`. **Una chiave `kuedro.…` nuova nel browser va in `KEPT`; un servizio esterno, un cookie o una statistica cambiano quello che la pagina dice** (e le statistiche vogliono il consenso prima): `tests/privacy.test.mjs` si ferma |
| `src/level-data.ts` | I 13 pezzi dalla scena Unity, `JOLLY_COLOR` |
| `src/profiles.ts` | Profili: `findProfile` (`profile=` nome, `~inline`, browser, database, `data/profiles.json`), `encodeProfile`, `DEFAULT_PANEL` |
| `src/profiles-db.ts` | I profili per tutti sul server (tabella `watermarksNT`, `/profiles`, `watermarks-nt.js` in SQLServer): `tableProfiles` (con l'ultima risposta in `localStorage`, `kuedro.profiles.db`), `sendProfile` («Pubblica per tutti»), `removeProfile` |
| `/admin` | La versione admin: è `index.html` con `data-admin` e `<base href="../web/">` (`buildAdmin` in `scripts/build.mjs`; `ADMIN` in `app/settings.ts`), con `?profile=nome` come nel gioco. `src/old-address.ts` ci porta chi apre `/web/?admin=1`; in locale e in `web_test/` vale `?admin=1`. Un link al gioco si fa con `gameHome()` |
| `src/auth.ts`, `src/gate.ts`, `src/login-buttons.ts` + `css/auth.css` | **Il login con Google e Facebook** davanti a `/build`, `/db`, `/stats` e `/admin`: `requireLogin()` (gate.ts) ferma la pagina finché non si è entrati; per proteggerne un'altra basta `await requireLogin()` all'inizio del suo script e il link a `css/auth.css`; un elemento `data-account` dice chi è entrato, con «Esci». `auth.ts` parla con il server (`/auth`, `auth.js` in SQLServer) e tiene il token: ogni richiesta che scrive usa `jsonHeaders()`. Chi può scrivere lo decide solo il server (`access.js`), e senza `data/auth.json` lì tutto resta aperto. Testata in `tests/auth.test.mjs` |
| `src/db.ts` | Database Unity: `dbQuery(sql)` (POST /query, base64), `DB_URL`, `?db=off` |
| `src/webgl-check.ts` | Importato per primo da `app.ts`, `viewer.ts`, `pezzi.ts`, `build.ts`, `stats-page.ts`: senza WebGL va alla stessa pagina di `/webTS` con gli stessi parametri (`webTSUrl`) e ferma lo script; `?nowebgl=1` lo fa apposta |
| `webts/` | **Versione senza WebGL** (`/webTS`): `canvas-renderer.ts` (stesse chiamate di `WebGLRenderer`, disegna su canvas 2D: facce piatte ordinate dal fondo, ombre sul pavimento, logo), `prepare.ts` (facce tagliate a misura di cella), `depth.ts` (profondità per le linee), `raster.ts`, `three.ts` (three.js con il renderer canvas al posto di `WebGLRenderer`), `webgl-check.ts`. `npm run compile` le compila in `webts-js/`, `npm run build` le mette in `dist-webts/`: il resto del gioco è lo stesso codice di `src/` |
| `src/count-worker.ts` | Worker per conteggi e aiuti (`countCovers` fuori dalla pagina) |
| `src/view3d.ts` | Palco 3D condiviso dai viewer: `createStage`, `colorChoice`, `lookOptions`, `syncUrl`, `embedPanel` |
| `src/viewer.ts` + `viewer.html` | (pubblicata in `/viewer` e `/viewerTS`; `src/old-address.ts` ci porta dal vecchio `web/viewer.html`) Una soluzione per figura e ID (`?goal=X&id=N`); «Forma» ha le figure di `goals` e di `goalsNT` (`&table=goalsNT`; `TABLES`, `addChoices`). Finché il database non risponde, o se non ci sono soluzioni, si vede la figura da sola (`showShape`) |
| `src/viewer-print.ts` | «Serigrafia» in viewer.html: scelte (`printBtn`, `printBox`, `logoPick`, `logoDefault`, `printOwn`), `?print=` e `?logocolor=`, e il disegno sui pezzi (`print-decals.ts`) |
| `src/panel-tabs.ts` | Le schede del pannello di viewer.html («Pezzi e colori» `piecesBox`, «Aspetto» `lookBox`, «Serigrafia» `printBox`) |
| `src/piece-colors.ts` | I colori scelti pezzo per pezzo in viewer.html (`PieceColors`, `?piececolors=`; quadratini in `#pieces`, «Azzera colori» `pieceColorsReset`), testata in `tests/piece-colors.test.mjs` |
| `src/pezzi.ts` + `pezzi.html` | I pezzi in 3D (`?piece=X`, `jolly-L3D1`, `tutti`) |
| `src/build.ts` + `build.html` | **Crea una figura** (pubblicata in `/build` e `/buildTS`, che usano gli script di `/web` e `/webTS`), cubo per cubo: tocchi (`tap`, `cellAt`), annulla (`change`/`undo`), ricerca della soluzione (`startCheck`), pannelli (`showState`) |
| `src/db-page.ts` + `db.html` + `css/db.css` | **Il database** (pubblicata in `/db`, usa gli script di `/web`): stato del server e versioni (`showServer`), tabelle, colonne, righe a pagine (`go`), filtri (`showHead`, `setFilters`), indirizzo `?table=&row=&size=&filter.COLONNA=` |
| `src/stats-page.ts` + `stats.html` + `css/stats.css` | **I grafici della ricerca** (pubblicata in `/stats` e, senza WebGL, `/statsTS`): soluzioni lungo il percorso (`showPath`), postazioni (`showStations`), soluzioni per range (`showYield`), indirizzo `?goal=&by=tries` |
| `src/search-stats.ts` | Da `goalsNT_stats` e `goalsNT_part` ai numeri dei grafici, senza pagina: i range nell'ordine della ricerca (`inOrder`, anche quelli divisi), i tratti (`stretches`), le postazioni; testata in `tests/search-stats.test.mjs` |
| `src/doubles.ts` | «Quali soluzioni sono doppie, e perché» in `/stats`: il conto (`showDoubles`) e l'esempio disegnato (`EXAMPLE`); le regole sono in `solution-tally.ts` |
| `src/original-solutions.ts` | Le **soluzioni del database originale** (`goals`, `solutions`) in `/stats`: quante, abbinate per forma alle ricerche di `goalsNT`, e il confronto (`compareText`); riquadro `originalTile` e tabella `showOriginals` in `stats-page.ts`. Testata in `tests/original-solutions.test.mjs` |
| `src/figure-box.ts`, `src/figure-view.ts` | La **figura accanto al primo grafico** di `/stats` (`#figure`): intera, oppure, passando sul grafico, i pezzi fissi del range in quel punto (`rangeAt` in `search-stats.ts`, `piecesOf` in `figure-search.ts`); in trasparenza una soluzione di quel range, o il tentativo che arriva più avanti, cercati qui dal worker (`src/range-explorer.ts`, testata in `tests/range-explorer.test.mjs`); un clic la ferma, `solutionBefore`/`solutionAfter` scorrono le soluzioni, `wholeFigure` torna intera. Solo per le ricerche fatte con la `SEARCH_VERSION` di adesso |
| `src/jolly-box.ts`, `src/jolly-solutions.ts` | **Le soluzioni per forma del jolly** in `/stats` (`#jolly`): una barra per forma (`jollyId` di `solutionsNT`, `loadCounts`) e, scelta una forma (solo allora si accende il secondo riquadro 3D, che rallenterebbe l'apertura), le sue soluzioni in 3D lette dal server a gruppi (`loadSolutions`; `jollyBefore`/`jollyAfter`/`jollyWhole`). Le domande e i numeri sono in `jolly-solutions.ts`, senza pagina, testata in `tests/jolly-solutions.test.mjs` |
| `src/charts.ts` | I grafici SVG di `/stats`: `createChart(box).show(...)`, colonne o linea, valori al passaggio e con le frecce |
| `src/column-filters.ts` | I filtri sotto le colonne di `/db`: da quello che si scrive alla condizione SQL (`conditions`; nelle colonne `hash_` i numeri sono caselle) |
| `src/db-tables.ts` | Le domande di `/db` al server, senza pagina: solo `SELECT` con `/query` (`rowsSql`, `readRows`), più `GET /version` (`server-info.js` in SQLServer) in `checkServer`; testata su un SQLite vero in `tests/db-tables.test.mjs` (`tests/sqlite-server.mjs`) |
| `src/figures.ts` | Le figure del giocatore, senza pagina (testata in `tests/figures.test.mjs`): codice nell'indirizzo (`encodeFigure`/`decodeFigure`), controlli (`partsFit`), elenco in `localStorage` (`kuedro.figures`, `sent` = già sul server), `customGoals` per il gioco (`goal=mia-CODICE&title=NOME`) |
| `src/solution-counts.ts` | Quante soluzioni ha una figura e da dove viene il numero (`SolutionCounts`, `countText`): vale sempre il **database**, poi la **cache** (ultima risposta, `kuedro.counts` in `localStorage`), poi il **file** `goals.json`; testata in `tests/solution-counts.test.mjs` |
| `src/search-coverage.ts` | Le **soluzioni di una figura in tutte le tabelle** (`tableStates`, `stateText`): quante e se ci sono tutte (`coverageOf`), sulle carte del menu e nell'elenco di `build.html` (`labelOptions` in `build.ts`). Verde = complete; blu = «in riflessione» (controllo finale del server, `goalsNT_stats.finished` = 2); arancione = incomplete o non si sa (sfuma verso il verde); rosso = errore o «da rifare» (`finished` = 3); per `goals` confronta il numero con la ricerca della stessa forma in `goalsNT_stats`. Testata in `tests/search-coverage.test.mjs` |
| `src/goal-sources.ts` | Le **tabelle** da cui il gioco legge figure e soluzioni (⚙, impostazione `sources`): `goals`, `goalsNT`; le righe di `goalsNT` (`newGoals`), quali figure mostra il menu (`shownGoals`) e da che tabella viene ognuna (`originsOf`, sulla carta in `.card__table`) |
| `src/difficulty.ts` | Quanto è **difficile una figura**, da 0 a 100 punti e in quattro livelli (`LEVELS`), con uno dei metodi di `METHODS` (`pointsBy`): `zones` dalla forma (`zonesOf`: le zone di 5 cubi quasi staccate che sono un pezzo si vedono subito e non contano, il resto pesa per quanto è ampio e per i modi di coprire ogni cubo, le figure piane hanno uno sconto), `tries` dai tentativi del giocatore simulato, `both` a metà, `times` dai tempi dei giocatori veri. **Tutti i numeri da ritoccare sono in `RULES`** |
| `src/player-sim.ts`, `src/sim-worker.ts` | Il giocatore simulato (`simulatedTries`, sempre le stesse partite) e il worker che lo esegue; se cambiano i suoi numeri alzare `SIM_VERSION` (sono in `localStorage`, `kuedro.difficulty`) |
| `src/play-times.ts` | I tempi dei giocatori veri dal server (`/times`, `play-times.js` in SQLServer): li manda `app/play-stats.ts` a partita finita senza aiuti, solo con il sì alle statistiche; `paces`: secondi per pezzo, solo per le figure con almeno `GAMES_MIN` partite |
| `src/solutions-db.ts` | Le domande al database sulle soluzioni (`/query`): `solutions` per le figure del gioco Unity, `solutionsNT` per le altre |
| `src/hint-places.ts` | La domanda di «Aiuto» al database: i posti di un pezzo nelle soluzioni con gli altri pezzi dove sono ora (quel pezzo resta fuori dalla domanda) |
| `src/solutions-search.ts` | «Trova le soluzioni» di build.html: prende range della ricerca dal server e li tiene finché non li ha finiti, con un worker per processore (`labour`); ogni pochi secondi manda soluzioni, punto raggiunto e statistiche (`talk`) (`POST /figures/solutions` e `/figures/search`, `figure-search.js` in SQLServer); testo dello stato in `solutionsText`, statistiche in `statsLines`; ricerca completa o no: `searchStatus`, `statusText` |
| `src/cover-search.ts`, `src/figure-search.ts`, `src/search-worker.ts` | La ricerca, **col jolly per ultimo**: prova solo i 12 pezzi fissi, e i 5 cubi che restano devono essere attaccati; scarta subito i buchi che nessun pezzo può riempire (`fits`). È divisa in parti che si fermano, riprendono e si dividono (`plan`, `run`, `split`, testata in `tests/cover-search.test.mjs`); `figure-search.ts` prepara una figura, il worker la esegue. Se cambiano l'ordine della ricerca o le righe di `partialProblem`, alzare `SEARCH_VERSION`: le posizioni salvate sul server non varrebbero più |
| `src/jolly-shapes.ts` | Le forme di 5 cubi: quelle del jolly (`LEVEL.jollyForms`) e quelle che non ha (`OTHERS`), con il nome scritto in `solutionsNT.jollyId`; le soluzioni con una di queste si contano a parte e il gioco non le legge (`JOLLYS_SQL`). **Per dare al jolly una forma nuova**: spostarla da `OTHERS` a `LEVEL.jollyForms` con lo stesso nome; le sue soluzioni ci sono già |
| `src/solution-tally.ts` | Statistiche delle soluzioni: doppioni col jolly uguale a un altro pezzo o con la figura girata (`tests/solution-tally.test.mjs`) |
| `src/search-view.ts` | «Mostra la ricerca»: i pezzi che la ricerca sta provando, al posto dei cubi |
| `src/placed-pieces.ts` | I pezzi messi e le caselle vuote trasparenti su un palco 3D: usato da `search-view.ts` e `figure-view.ts` |
| `src/shared-figures.ts` | Le figure sul server (`POST /figures`, `figures.js` in SQLServer): `sendFigure`, `sendUnsent`, `sendSolutions`, `resetSolutions`, `exchangeWork`; nel menu del gioco le aggiunge `addSharedGoals` |
| `src/tags.ts` | I **tag** delle figure: di partenza `Origin` (figure del database Unity) e `Custom` (tutte le altre), gli altri dal server (`/figures/tags`, `figure-tags.js` in SQLServer; ultima risposta in `localStorage`, `kuedro.tags`); quali figure e quali tab mostra il menu (`shownTags`, `tagMenu`); testata in `tests/tags.test.mjs` |
| `src/build-goal.ts` | «Livello» e «Autore» di build.html: quelli della figura sul server (`GET` e `PUT /figures/goal`, tabella `goalsNT`) |
| `src/build-tags.ts` | Il riquadro «TAG» di build.html: creare, dare, togliere, eliminare |
| `src/face-print.ts` | **Serigrafia sulle facce** di una figura, senza pagina (testata in `tests/face-print.test.mjs`): i lati (`SIDES`), il codice `front.top~TESTO` (`encodePrint`/`decodePrint`; senza testo il logo; `front(10,-5,150,45)` il disegno spostato e ingrandito, in %, e girato, in gradi (facoltativo): `Place`; fino a 3 disegni per lato (`PRINTS_PER_SIDE`), gli altri dopo `|`; `front*id` un'immagine caricata; tutto controllato anche dal server in `goals-nt.js`), quali caselle si vedono da un lato (`printedSide`). Sta nella figura salvata nel browser e nel link (`&print=`, `printFor` in `figures.ts`) e sul server tra le opzioni della figura (`print` in `opts`). Nel gioco vince, in ordine: indirizzo, figura salvata qui e non ancora sul server, `goalsNT.opts`, ⚙ (`printCode` in `app/figure-print.ts`) |
| `src/print-decals.ts` | Disegna la serigrafia sui pezzi (`printDecals`): il disegno intero di ogni lato e la parte che cade sulle caselle di un pezzo; inchiostro uguale al logo (`inkMaterial` in `material.ts`). Nel gioco `PieceView.showPrint`: solo sui pezzi messi dove resta una soluzione (`refused`, `unchecked`), e compare brillando (`shine`) |
| `src/print-box.ts` | I comandi semplici per scegliere la serigrafia (facce, logo o testo uguale su tutte): viewer.html e riga di ⚙. «Disegni vari»: una serigrafia di build.html, che resta com'è finché non se ne sceglie un'altra |
| `src/print-picture.ts` | Il disegno di un lato (logo o testo) alla sua posizione e grandezza, su un canvas |
| `src/print-editor.ts` | Il riquadro «SERIGRAFIA» di build.html: ogni faccia stampata ha una scheda (`.pad[data-side]` in `printPads`) con la vista piatta e fino a 3 disegni (`[data-act="pick"]`, `add`, `remove`): logo, testo o immagine (`upload`), che si trascinano, si ingrandiscono e si girano |
| `src/print-images.ts` | Le immagini caricate: rimpicciolite (512 px), tenute nel browser (`kuedro.image.<id>`) e sul server (`/figures/images`, tabella `imagesNT`); l'id è l'inizio dello SHA-256 |
| `src/level-options.ts` | **Opzioni fisse di una figura** (colonna `opts` di `goalsNT`, JSON con i nomi delle impostazioni): valgono al posto di quelle generali quando la si gioca e non si salvano tra quelle del giocatore (`FixedOptions`). In `app/figure-options.ts`: 📌 in admin (`.admin__pin`), `adLevel`, `sendOptions` |
| `src/keys.ts` | **I tasti del gioco**, senza pagina (testata in `tests/keys.test.mjs`): i comandi con il tasto di partenza (`ACTIONS`), l'impostazione `keys` (`readKeys`/`writeKeys`, solo quelli cambiati), lo scambio (`giveKey`), il comando di un tasto premuto (`actionOf`). **Un comando nuovo**: la sua riga in `ACTIONS` e che cosa fa in `DO` di `app/keyboard.ts`; la riga in ⚙ viene da sola |
| `src/solver.ts` | `findSolution(level, cells)`: cerca una soluzione di una figura nel worker, ripartendo più volte con le posizioni mescolate |
| `src/goal-names.ts` | I nomi mostrati delle figure (`GOAL_NAMES`) |
| `src/embed.ts` | `<div data-kuedro="viewer|pezzi">` diventa un iframe |
| `css/style.css` / `css/viewer.css` / `css/build.css` | Stili del gioco / dei viewer / di `build.html` (sopra quelli dei viewer): i due pannelli ai lati della figura, sul telefono uno alla volta sotto |
| `data/goals.json` | Le 6 figure del database con soluzione salvata e numero di soluzioni (riserva se il database non risponde), più quelle proprie del gioco (senza `ids`: `inDatabase` in `game.ts`), con tutte le soluzioni in `layouts` |
| `figures/*.txt` | I disegni delle figure proprie del gioco (`RockHorns` = «Rock n' Roll» 🤘): si cambia il disegno e si lancia `npm run compile && node scripts/add-goal.mjs RockHorns` |
| `data/profiles.json` | I profili per tutti che non sono nella tabella `watermarksNT` (se un profilo è lì, vale quello). **MItch lo cambia direttamente su GitHub**: prima di toccarlo rileggilo sempre da `origin/main` (anche `web/data/` e `webTS/data/`) e non rimettere valori vecchi. Se è stato cambiato a mano in `web/` o `webTS/`, la pubblicazione lo riporta in `web-src/` (`scripts/keep-profiles.mjs`) |
| `scripts/` | `compile.mjs` (`src/` → `js/`), `serve.mjs` (server locale), `build.mjs` (copia in `dist/`), `import-goals.mjs`; quali test lanciare: `test-changed.mjs`, `test-scope.mjs`, `ci-scope.sh` |
| `tests/` | `game.test.mjs`, `figures.test.mjs`, `cover-search.test.mjs`, `solution-tally.test.mjs`, `material.test.mjs`, `raster.test.mjs` (Node), `e2e.mjs` (browser) con una sezione per file in `e2e/` (`harness.mjs`: le parti comuni), `modules.mjs` (**i moduli: file → test**), `fake-db.mjs` |

## Moduli del gioco (`src/app/`)

Si caricano nell'ordine di `src/app.ts` e ognuno importa solo quelli **prima** di lui. Per chiamare una funzione di uno che viene **dopo**: `later.nome()` (`links.ts`; chi la offre la dà con `provide` in fondo al file). Quello che più moduli **cambiano** sta in `state` (`state.ts`: `state.selected`, `state.mono`, `state.drag`…). `tests/scope.test.mjs` controlla l'ordine.

| Modulo | Cosa c'è |
|---|---|
| `language` | La lingua e il suo menu (`#lang`); i moduli con dei testi prendono `t` da qui, così aspettano le parole |
| `looks` | I valori dell'aspetto: `LOOKS`, `LOOK` |
| `settings` | Profilo in uso (`ADMIN`, `reduced`), `store`, impostazioni (`SETTINGS`, `settings`, `saveSettings`), `HINT`, `CONTROLS` |
| `current-game` | Livello, figure (`loadGoals` più `customGoals`), `goal`, `game`, pezzi fissi (`isLocked`), `pieceLabel` |
| `ui` | Elementi della pagina (`ui`), `toast`, `onTap` |
| `scene`, `camera` | Renderer, luci, ombre, texture, `cellToWorld`, `toScreen`; vista orbitale e inquadratura (`freeArea`) |
| `piece-look`, `piece-view`, `views` | Geometria, materiale e colore; `PieceView` (voli `flyIn`/`leaveTray`, `updateHome`, `FLY`, logo sul pezzo O, `partyLook`); scatola e pezzi nella scena |
| `figure-print` | Serigrafia sulle facce: quale vale (`printCode`), `applyFacePrint` |
| `party` | Festa a figura finita: `startParty`/`stopParty`, `partyTime` |
| `thumbs` | Miniature delle carte, `trayPose` (dove un pezzo 3D coincide con la sua carta: partenza e arrivo dei voli) |
| `controls`, `colors` | Bottoni/Gesti/SketchUp (`gestures()`, `axisByAxis()`); colore dei pezzi |
| `selection` | `select` (un pezzo dal vassoio va intorno alla figura: `game.placeFromTray` + `parkScore`), carte del vassoio, forme del jolly |
| `difficulty-badges` | La difficoltà sulle carte del menu (`.card__difficulty`), una figura alla volta; worker del giocatore simulato, tempi dal server |
| `goal-menu` | Menu figure (`setGoalPanel`), tag e tabelle, numeri di soluzioni (`counts`), `syncLogo` |
| `restart` | Ricominciare: `start` (i pezzi già messi all'inizio), `layStart`, `restartWith`, `restart`, `placeLayout` |
| `challenge` | **Sfida / «Soluzione da giocare»**: `challenge`, `preview`, `loadPreview`, `buildPreview`, `startChallenge`, `playSolution` (gioca una soluzione con dei pezzi già messi), `endChallenge`, `updateSearchDone` |
| `next-game` | **Dopo «Risolto!»**: le scelte (`againUi`) e la partita successiva, preparata mentre si gioca (`next`, `prepare`): un'altra soluzione della figura (`anotherSolution`: database, file, poi cercata sul dispositivo) con un pezzo già messo in meno |
| `plugins-panel` | ⚙ «Plugin»: la sezione di ogni plugin (`sectionOf`), `showPlugins` |
| `keys-panel` | ⚙ «Tastiera»: il tasto di ogni comando, la scelta (`wait`), `keys` (quelli di adesso), `showKeys` (righe, titoli dei bottoni, istruzioni) |
| `settings-panel` | Pannello ⚙: ombre, sfondo, aiuti, sensibilità, Ripristina |
| `profiles-panel` | Pannello ridotto (righe `data-set`; senza parametri il gioco è il profilo `semplice`, `?advanced=1` il gioco completo) e versione admin (`currentProfile`, `saveEditing`: ogni cambio va nel profilo aperto, di base `semplice`; `state.admin`) |
| `figure-options` | Le opzioni fisse di una figura, 📌 |
| `photo-import` | **Da una foto**: strati, foto 3/4, angoli, celle, `checkPhoto`, `startPlay` |
| `solution-count` | Conteggio soluzioni: worker locale (`countSolutions`) e database (`countFromDb`), `#solCount` |
| `progress` | `refresh()`: stato, progresso, «Risolto!» a ogni cambio |
| `holes`, `overlap`, `screen-options` | Posti vuoti nascosti; cubi rossi sulle caselle condivise (`showOverlap`); zoom, «0 / 13», caselle vuote (`applyScreen`) |
| `moves` | Spostamenti e rotazioni dai bottoni |
| `hints` | **Aiuto**: `nextHint`, `namePiece` (quale pezzo), `showPlace`/`showHint` (dove va), worker degli aiuti; livello «Mista»: `mixedHintPiece` in `game.ts` |
| `hint-limit` | Quanti aiuti può avere una partita (`hintMax`): che cosa conta (`tell`), quanti ne restano (`hintsLeft`) |
| `put-down` | Il pezzo appena lasciato: c'è ancora una soluzione? (`checkPutDown`) |
| `undo` | **Annulla mossa** (`#undo`, Ctrl+Z): `undo`, `forgetMoves` (nuova partita); una pressione del puntatore = una mossa |
| `about` | La finestra About (`#about`): i testi sono in `CONTENT`; in fondo il link «Privacy e cookie» (`aboutPrivacy`, in ⚙ `settingsPrivacy`) |
| `timer` | Il cronometro della sfida (`#timer`): va solo a sfida in corso, senza menu aperti (`menuOpen`) e con la pagina in vista; il conto è in `src/stopwatch.ts` |
| `play-stats`, `consent-bar` | Statistiche: a ogni fotogramma guarda la partita e la racconta a `PlayLog` (`playFrame`; `IDLE` = dopo quanto il tempo si ferma); la domanda del consenso (`#consent`) |
| `keyboard`, `canvas-pointer` | Tastiera, chiusura menu; tocco e mouse sulla scena (vista, zoom, tocchi) |
| `gesture-options`, `arrows`, `zones`, `move-follow`, `turn-follow`, `drag` | Gesti sui pezzi: zone (grandezza fissa sullo schermo: `ZONE`, `zoneRadius`), frecce, il pezzo che segue il puntatore (`move-follow`: `dragTo`, uno o due assi; `turn-follow`: `turnTo` dal bordo, `turnBy` a cerchio, `turnAlong` lungo una linea, tutti con `spin` / `endSpin`; `PieceView.swing` e `slide`), le pressioni sul pezzo (`drag`) |
| `axis-moves` | «SketchUp»: l'asse in mano (`axisInHand`), che cosa fa un clic (`axisClick`: asse dopo, poi fermo; da fermo sposta, ruota o lascia; `axisMode`), il pezzo che segue il mouse senza premere (`follow`), le linee colorate (`#axisLines`) |
| `sticks` | I due stick sullo schermo (`#sticks`, con un pezzo in mano): che cosa è un passo (`KINDS`: direzioni dei gesti, `game.move` e `turnPiece`), le dita (due insieme, un solo ↶), le frecce |
| `visitor-places` | Dove si mette il gatto: accanto a un pezzo, a portata di zampa e in vista (`reachOne`), o in un angolo a riposare (`nook`) |
| `visitor` | Il gatto (o un altro di `VISITORS`): l'attesa senza mosse, che cosa trova nella figura (`look`), i colpi (`strike`), scacciarlo (`shoo`: un tocco sul gatto, `tapVisitor`, o una mossa prima del colpo; girare la visuale no; poi torna una volta a soffiare alla freccia), i clic (`clickedNear`: lontano un agguato, vicino soffia) e la figura com'era (`putBack`) |
| `frame` | `resize`, `frame`, miniature |
| `test-hooks` | `window.kuedroTest` (usato solo dai test) |
| `session` | `saveSession` / `restoreSession` (`sessionStorage` per figura, `?fresh`), avvio della pagina |

## Interfaccia: testo visibile → id

| Dove | Testo / cosa | id |
|---|---|---|
| Barra in alto | logo Kuedro e versione in piccolo, in alto a sinistra, con il bottone della figura SOTTO (`.brandwrap`, grandezza `--logo`; prova: blocco «TRY» in fondo a `css/style.css`, cancellarlo riporta il logo dietro il bottone) (scritta da `scripts/build.mjs`: versione di `package.json` e data; «sviluppo» senza build; sparisce se il menu figure o «Soluzione da giocare» lo coprono: `syncLogo`) | `brandLogo`, `version` |
| | il logo Kuedro apre **About**, come «About» in ⚙; il logo MItch (`textures/mitch_logo.svg`, lo stesso di E-motion) sta solo lì dentro | `aboutBtn`, `aboutSettings`; finestra `about`, `aboutText`, `aboutVersion`, `aboutClose` |
| | etichetta gialla «🚧 Build · Test · Grow» accanto al logo (si nasconde sotto i pannelli come il logo: `syncLogo`; stile `.wip`) | `wip` |
| | nome figura (apre il menu figure) | `goalBtn`, `goalName` |
| | «0 / 13» pezzi messi | `progress` |
| | cronometro della sfida, «⏸» con un menu aperto | `timer` |
| | ↶ annulla, «Aiuto», ⚙ | `undo`, `hint`, `settingsBtn` |
| | bandiera della lingua in alto a destra, elenco delle lingue | `langBtn`, `langList` |
| | Zoom +/−, ⌂ | `zoomIn`, `zoomOut`, `viewReset` |
| | «Soluzioni nel database…», «N posti vuoti nascosti» | `solCount`, `holes` |
| Fine partita | «Risolto!», frase a sorpresa, info, «Come vuoi ricominciare?»: − «Altra soluzione, N pezzi in meno» + (la partita successiva già pronta; «Con N pezzi in meno», stessa soluzione, se non ce n'è un'altra), «Con gli stessi N pezzi», «Da vuoto» (`restart()`; «Gioca ancora» se si era partiti da vuoto), Chiudi | `solved`, `solvedCheer`, `solvedInfo`, `againAsk`, `againLess`, `againFewer`, `againMore`, `againSame`, `again`, `solvedClose`; fuochi: canvas `.party` |
| Menu figure | griglia figure, ✕, «▶ Gioca» (attivo solo con dei pezzi riconosciuti dalle foto: `photo.recognised`), «📷 Importa…», «🧩 Sfida» | `goalPanel`, `goalGrid`, `goalClose`, `goalPlay`, `photoBtn`, `chStart`, `chInfo` |
| | tab dei tag, «Nessuna figura…» | `goalTabs`, `goalNone` (`showGoalTags`) |
| Dialogo **Soluzione da giocare** | pannello, vista 3D, info | `previewPanel` (centrato, la vista 3D si stringe per primi: CSS `#previewPanel`), `pvView`, `pvInfo`, `pvGoal` |
| | ◀ numero ▶ / totale, 🎲 | `pvPrev`, `pvIndex`, `pvNext`, `pvTotal`, `pvRandom` |
| | «Soluzioni esistenti: N · origine dati: …», ricerca completata o no | `pvSource`, `pvSearch` (sempre in `/admin`, altrimenti con l'impostazione `searchDone`) |
| | **Pezzi già messi** − N + | `pvLess`, `pvCount`, `pvMore` |
| | «🔀 Altri pezzi», «Jolly: solo la forma…» | `pvShuffle`, `pvJolly`, `pvJollyRow` |
| | «← Figure e foto», «▶ Gioca questa soluzione», ✕ | `pvBack`, `pvPlay`, `pvClose` |
| **Da una foto** | pannello, foto, aiuto, stato | `photoPanel`, `photoCanvas`, `photoHelp`, `photoStatus` |
| | Scegli foto, Ruota griglia, Inverti, Rileva, Pulisci | `photoPick`, `photoTurn`, `photoInvert`, `photoDetect`, `photoReset` |
| | Controlla, Altra disposizione, Mostra la soluzione, «▶ Gioca con questi pezzi» | `photoBuild`, `photoNext`, `photoSolve`, `photoPlay` |
| **Impostazioni ⚙** | Ombre, colore, Multicolore, sfondo | `setShadows`, `colorPick`, `colorMulti`, `bgPick`, `bgSwatches`, `bgDefault` |
| | colore della serigrafia sul pezzo 2×2, «Oro» | `logoPick`, `logoDefault` (`applyLogo`; `setLogoColor` in `material.ts`) |
| | serigrafia sulle facce sì/no (con lei il logo sul pezzo 2×2 non si vede) | `setFacePrint` (`facePrint`) |
| | che cosa stampare sulle facce, per le figure senza una serigrafia loro | `setPrintSides`, `setPrintWhat`, `setPrintText`, `setPrintOwn` (`print`) |
| | luce: intensità, colore, «Bianca» | `setLight`, `lightPick`, `lightDefault` (`applyLight`); nei viewer `lightRange`, `lightPick` |
| | Bottoni / Gesti / SketchUp | `ctlButtons`, `ctlGestures`, `ctlSketchup` (`app/controls.ts`; `app/axis-moves.ts`) |
| | istruzioni, zone, frecce, fuori → vassoio, salta le rotazioni inutili, spostamento su un solo asse | `setHelp`, `setZones`, `setArrows`, `setOutToTray`, `setSkipTurns` (`turnsOf` in `app/moves.ts`, `usefulTurns` in `game.ts`), `setOneAxis` |
| | clic fuori deseleziona, zone solo sul selezionato, cornice blu (nel profilo `semplice` si vedono solo in `/admin`) | `setClickOut` (`letGo`), `setZonesOne` (`activePiece`), `setSelFrame` (`PieceView.frame`) |
| | sovrapposizioni: cubi rossi, posto libero quando si lascia il pezzo (solo in `/admin`) | `setShowOverlap` (`showOverlap`, `game.sharedCells`), `setFreeOnDrop` (`offOthers`, `game.freePosition`) |
| | il pezzo lasciato dice se la posizione è buona (saltello o scossa) | `setReactions` (`reactions`) |
| | «Plugin»: una sezione per plugin, con «Abilita» in alto a destra (`app/plugins-panel.ts`, dai plugin di `PLUGINS`) | `plugins`, `plugin-gatto`: `setCat` (`cat`), `setCatAfter` (`catAfter`), `setCatMode` (`catMode`), `setCatStays` (`catStays`), `setCatPermanent` (`catPermanent`); `plugin-stick`: `setSticks` (`sticks`), `setStickMove` (`stickMove`), `setStickSize` (`stickSize`) |
| | «Tastiera»: configura i tasti (in ogni profilo: `ALWAYS` in `app/profiles-panel.ts`; non sul telefono) | `keysBox`, `keysList` (`data-key`), `keysNote`, `keysReset` (`keys`) |
| | sensibilità, velocità vista, livello aiuti | `setSens`, `setViewSpeed`, `setHints` |
| | aiuto: cerca sul dispositivo se mancano meno pezzi di (5) | `setHintLocal` (`hintLocal`) |
| | massimo di aiuti per partita (0: senza limite); quanti ne restano: pallino su «Aiuto» | `setHintMax` (`hintMax`), `hintLeft` |
| | distanza tra i pezzi: iniziali / mobile / fissati | `setGapStart`, `setGapMove`, `setGapFixed` |
| | smussatura dei pezzi / fissati | `setBevel`, `setBevelFixed` (`pieceBevel(kind)`; i fissati in `PieceView.update`) |
| | smussatura tonda | `setBevelRound` (uniform `round` di `woodMaterial`, `kTurn` nello shader); nei viewer `roundBtn` |
| | scelta della figura: mostra / escludi le figure con il tag, visualizza in tab | `setTags` (`tagsOff`: i tag spenti), `setTagsOut` (`tagsOut`: quelli esclusi, vincono sempre), `showTagSetting`, `setTagTabs` (`tagTabs`) |
| | bottoni zoom, «0 / 13», caselle vuote | `setZoomBtns`, `setProgress`, `setEmptyCells` (scelte con `data-v`) |
| | leggi figure e soluzioni da | `setSources` (`sources`, `showSourceSetting`) |
| | profili (in `/admin`), barra del profilo | `adminBox`, `adProfiles`, `adLoad`, `adDelete`, `adName`, `adSave`, `adLink`, `adExport`, `adPublish` («Pubblica per tutti»), `adEditing`, `adStatus`, `profileBar`; ogni riga ha `data-set` |
| | conteggio soluzioni, calcolo locale, ricerca completata, Ripristina | `setSolCount`, `setSolLocal`, `setSearchDone`, `setReset` |
| | difficoltà sulle carte delle figure: il metodo, o «Nascondi» (`difficulty`) | `setDifficulty` |
| Pezzo selezionato | nome, stato, «Forma» (jolly), «Vassoio», «Fatto» | `controls`, `pieceName`, `pieceStatus`, `jollyForms`, `toTray`, `done` |
| Jolly | scelta forma: sta in `.spacer`, accanto alla figura (colonna a destra; su telefono una riga sopra i comandi, girato una colonna a sinistra), e `freeArea()` inquadra la figura nel resto; se la figura è piana ci sono solo le forme piane (`jollyChoice` in `game.ts`) | `jollyPanel`, `jollyGrid`, `jollyClose` |
| In basso | vassoio dei pezzi | `tray` |
| **Crea una figura** (`build.html`) | Pannelli ai lati: «Figura» a sinistra, «Soluzioni» a destra; sul telefono i due bottoni sotto la figura (`src/panel-tabs.ts`) | `figurePanel`, `solutionsPanel`, `panelTabs` |
| | «N / 64», «Seleziona…», stato, cosa farà «Salva» (`src/save-plan.ts`) | `count`, `startFrom`, `status`, `saveNote` |
| | Aggiungi, Togli, Annulla, Vista | `modeAdd`, `modeRemove`, `undo`, `reset` |
| | «Trova le soluzioni» / «Ferma», stato della ricerca, completata o no | `solve`, `solutions`, `searchDone` |
| | «Trova una soluzione» (si ferma alla prima nuova e la mostra), «Torna ai cubi» | `solveOne`, `showCubes` |
| | «Invia ogni N soluzioni» | `collect` |
| | «Azzera soluzioni» (due tocchi) | `clear` (`clearSolutions`) |
| | «Statistiche della ricerca», «Come funziona la ricerca» | `stats` (`statsLines`), `method` |
| | «Mostra la ricerca»: pezzi messi e prove | `watch`, `looking` |
| | «Livello», «Autore» | `level`, `author` |
| | SERIGRAFIA: facce, logo o testo | `printSides` (`data-side`), `printPads` |
| | TAG: tag della figura, ✕ elimina il tag per tutti, «Crea tag» | `tags`, `tagName`, `tagAdd`, `tagsOff` |
| | nome (è di una forma sola: `followTitle`, `setTitle`; le soluzioni sul server vanno sotto il nome della figura), Salva, Gioca, Copia link, Elimina, «Le mie figure» | `title`, `save`, `play`, `link`, `delete`, `mine` |

## Test: lancia solo quelli che servono

**`npm run test:changed`** guarda che cosa è cambiato da `main` (anche non ancora nel commit) e lancia solo i test di quelle parti, con e senza WebGL; `-- --list` dice solo quali. Di solito basta questo. La CI fa la stessa scelta.

```bash
cd web-src
npm run test:changed                       # solo le parti cambiate
npm test                                   # logica (Node), ~2 s
npm run build                              # i test browser usano dist/ se c'è: rifarlo dopo ogni modifica!
npm run test:e2e -- --list                 # le sezioni
npm run test:e2e -- sfida                  # una sezione (~30 s invece di ~3 min)
npm run test:e2e -- foto viewer            # "foto" = foto, foto-livelli, foto-angoli, foto-strati
E2E_TIME=1 npm run test:e2e -- mouse       # con i tempi di ogni controllo
E2E_TARGET=webts npm run test:e2e         # gli stessi test su dist-webts/ (/webTS), con WebGL spento
```

In locale: `CHROMIUM_PATH=/opt/pw-browsers/chromium`. I test aprono il gioco con `?advanced=1` (il gioco completo): `open(opzioni, "simple")` apre quello senza parametri. Il browser dei test è in italiano (`locale` in `harness.mjs`). Tutte le sezioni girano 3 alla volta (`E2E_JOBS`).

| Sezione e2e | Cosa copre | Tempo (da sola) |
|---|---|---|
| `telefono-gesti`, `telefono` | apertura su telefono, Bottoni, pezzo fuori, Aiuto, risolvi | ~40 s |
| `quadrato` | scelta figura, dialogo sfida, conteggi database/locale | ~45 s |
| `tastiera`, `mouse` | desktop: tastiera, gesti col mouse | ~5 s, ~40 s |
| `tasti` | ⚙ «Tastiera»: cambiare e scambiare i tasti, ricarica, Ripristina | ~10 s |
| `assi` | desktop e telefono: «SketchUp», un asse alla volta | ~30 s |
| `stick` | i due stick: ⚙, spostare e ruotare, due pollici insieme, ↶, telefono dritto e girato | ~45 s |
| `jolly` | la scelta della forma non copre la figura (telefono, girato, desktop) | ~15 s |
| `annulla` | bottone ↶ e Ctrl+Z | ~10 s |
| `volo` | pezzi che volano dalla carta del vassoio al posto e ritorno | ~5 s |
| `impostazioni` | pannello ⚙, salvataggio, parametri URL | ~25 s |
| `aiuto-misto` | livello «Mista» dell'Aiuto | ~10 s |
| `aiuto-ricerca` | quando l'Aiuto cerca sul dispositivo (`hintLocal`) | ~5 s |
| `aiuto-massimo` | il massimo di aiuti per partita (`hintMax`) | ~5 s |
| `sfida` | «Soluzione da giocare», pezzi già messi (fissi, animati), jolly, database | ~25 s |
| `cronometro` | il cronometro della sfida: parte, si ferma con un menu aperto, riprende, ricarica, ricomincia | ~20 s |
| `accesso` | il login: pagine chiuse, chi entra e chi no, «Esci», server spento o senza login | ~5 s |
| `profili` | Schermo (zoom, 0 / 13, caselle vuote), figure al centro, admin, `profile=` | ~20 s |
| `vuoti` | posti vuoti nascosti, un pezzo alla volta («Fatto»), Aiuto del pezzo scelto, separazione, saltello o scossa del pezzo lasciato | ~10 s |
| `gatto`, `gatto-resta` | il gatto: le modalità, ↶, scacciarlo, danni permanenti, ⚙; resta nei paraggi, i pezzi fissi, i profili | ~50 s l'una |
| `about` | il logo Kuedro, la finestra About con il logo MItch | ~5 s |
| `privacy` | «Privacy e cookie»: niente cookie né altri siti dal gioco, i testi, «Cancella i dati salvati» | ~5 s |
| `statistiche` | la domanda del consenso, niente di Google prima del sì, gli eventi di una partita, il no | ~10 s |
| `lingue` | menu con la bandiera, lingua del browser, i pezzi restano, `?lang=` | ~15 s |
| `foto`, `foto-livelli`, `foto-angoli`, `foto-strati` | import da foto | ~15–25 s l'una |
| `costruisci` | build.html: cubi, soluzione, salva, tutte le soluzioni, gioca, link | ~15 s |
| `seleziona` | build.html: cambiare la figura scelta, cloni, copie di quelle del gioco (`src/save-plan.ts`) | ~5 s |
| `pannelli` | build.html: i due pannelli non coprono la figura, anche sul telefono | ~5 s |
| `serigrafia` | il disegno sulle facce: build.html, gioco, ⚙ | ~15 s |
| `opzioni-figura` | le opzioni fisse di una figura (`goalsNT.opts`) e 📌 in admin | ~8 s |
| `fonti` | ⚙ «Leggi figure e soluzioni da»: `goals`, `goalsNT`, `figures` | ~5 s |
| `tag` | tag delle figure: build.html, ⚙ e menu, tab | ~10 s |
| `grafici` | stats.html: postazioni, percorso, figura e combinazioni, altra figura, database originale | ~2 s |
| `database` | db.html: stato del server, tabelle, righe a pagine | ~2 s |
| `viewer` | viewer.html, embed.js, pezzi.html | ~6 s |

### I moduli e i loro test (`tests/modules.mjs`)

Ogni file del gioco è in un modulo, e ogni modulo dice quali sezioni del browser lo provano. I test di logica (`*.test.mjs`) si trovano da soli, da quello che importano. In pratica:
- una parte sola (`photo.ts`, `app/hints.ts`, `db-page.ts`…): le sue sezioni;
- `index.html`: solo la parte del pannello cambiato (`goalPanel`, `previewPanel`, `photoPanel`, `settingsPanel`), altrimenti tutte quelle del gioco;
- `css/style.css`, `textures/`: le sezioni rapide (`QUICK`); un test: solo lui; i `.md`: niente;
- quello che usano tutti (`game.ts`, `material.ts`, `data/goals.json`, `package.json`, `harness.mjs`, il workflow), o un file che nessun modulo ha: tutto.

**Un file nuovo** va messo in un modulo di `tests/modules.mjs` (lo controlla `tests/scope.test.mjs`); **una sezione nuova** è un file in `tests/e2e/`, da nominare nel suo modulo. Meglio codice in un modulo suo che nei file comuni: meno test a ogni modifica.

Nel messaggio del commit (e nel **titolo della PR**, che finisce nel commit di merge su `main`): `[completi]` lancia tutto; `[grafica]` conta le pagine `.html` come sola grafica (solo se hai toccato aspetto e testi, non id, script o struttura).

Per pubblicare subito, senza aspettare i test: «Run workflow» di «Web game» su `main` con `senza_test` (`gh api -X POST repos/MItchPisa76/Kuedro/actions/workflows/web.yml/dispatches -f ref=main -F 'inputs[senza_test]=true'`). I test del push vanno avanti per conto loro, e una pubblicazione così non conta come provata. Solo se lo chiede l'utente.

La CI (`scripts/ci-scope.sh`) conta le modifiche dall'ultimo `main` con i test passati. Dopo il merge, se `web-src/` è uguale al ramo già provato, i test non si ripetono: solo build e pubblicazione. «Run workflow» a mano lancia tutto.

## Pubblicazione

Push su un ramo → CI (test) → copia in `web_test/` su `main` (condivisa: vince l'ultimo push).
Push su `main` → CI → `https://mitchpisa76.github.io/Kuedro/web/` e la versione senza WebGL `https://mitchpisa76.github.io/Kuedro/webTS/`. Anche `/build` e `/buildTS` (la pagina che crea le figure), `/viewer` e `/viewerTS` (le soluzioni in 3D) `/db` (il database) e `/stats` (i grafici della ricerca) e `/admin` e `/adminTS` escono solo da `main`. Dettagli nel README e in `.github/workflows/web.yml` (alla radice del repository).
