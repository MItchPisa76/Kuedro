# Kuedro web: mappa per modifiche rapide

Il sorgente del gioco è solo `web-src/` (i percorsi qui sotto partono da lì). `web/` e `web_test/` sono le copie pubblicate dalla CI:
non si modificano a mano. La parte Unity del repository (Build/, TemplateData/, Data/, StreamingAssets/) si ignora sempre.
Rispondi in italiano; testi del gioco e commit in italiano, commenti nel codice in inglese.

Il codice è **TypeScript** in `src/*.ts` (strict, `tsconfig.json`). `npm run compile` lo traduce in `js/` (generata, ignorata da git: non modificarla); dev, test e build compilano da soli. `npm run typecheck` controlla solo i tipi. I test e le pagine importano i file compilati (`js/…js`). Tipi di three.js da `@types/three` (stessa versione di `vendor/`), helper DOM tipati in `src/dom.ts` (`$`, `find`, `kids`).

## Come indicare una modifica (per chi chiede)

Basta nominare una di queste cose, e si va dritti al punto:
- il **testo che vedi** (es. «Soluzione da giocare», «Pezzi già messi», «Aiuto», «Controlla»), oppure l'**id** dell'elemento qui sotto;
- la **pagina**: gioco (`index.html`), `viewer.html` (una soluzione in 3D), `pezzi.html` (i pezzi in 3D), `build.html` (crea una figura), `db.html` (il database), `stats.html` (i grafici della ricerca), `embed.js` (widget per altre pagine);
- la **sezione** di `app.ts` (tabella sotto) o la **sezione dei test** (es. «sfida»).

Esempio: «Nel dialogo Soluzione da giocare (`previewPanel`), il bottone `pvShuffle` deve…».

## File

| File | Cosa contiene |
|---|---|
| `index.html` | Tutta l'interfaccia del gioco (barra, menu figure, dialogo sfida, foto, impostazioni, vassoio) |
| `src/app.ts` | Il gioco nel browser: scena three.js, UI, sfida, foto, conteggi, aiuti, gesti. Sezioni sotto |
| `src/game.ts` | Logica pura (Node, testata in `tests/game.test.mjs`): pezzi, 24 rotazioni, `Game`, `solve`, `countCovers`, `hintCandidates`, `findLayouts`, `partialProblem`, `challengeFrom`, hash e `countSql` per il database |
| `src/history.ts` | Annulla: `History` (la figura prima di ogni mossa; `begin`/`end` = un gesto solo, `join` = parte della mossa precedente), testata in `tests/history.test.mjs` |
| `src/photo.ts` | Riconoscimento da foto: omografia, celle, maschera pezzi, angoli, pose camera (`findCorners`, `fitOrbit`, `carve`, `analyse`) |
| `src/material.ts` | Legno: geometria dei pezzi con bordi arrotondati, texture faggio, colori (`parseColor`), logo Kuedro sul pezzo quadrato (`logoDecals`, gioco e viewer) e quanto brilla (`LOGO_SHINE`, anche per `/webTS`) |
| `src/light.ts` | La luce: `lighting(lampade)` scala e colora insieme tutte le luci di una scena (gioco, carte del vassoio, viewer), limiti in `LIGHT` |
| `src/celebrate.ts` | La festa a figura finita: fuochi d'artificio e coriandoli su un canvas, frase e sorpresa a caso (`SURPRISES`: arcobaleno, salto, giro; i pezzi la fanno in `app.ts`, sezione `celebration`) |
| `src/reactions.ts` | La risposta del pezzo appena lasciato e controllato (`checkPutDown` in `app.ts`): `good` (saltello, ✓) se c'è ancora una soluzione, `bad` (scossa, ✗) se non ce n'è più; movimenti, durata e colori in `REACTIONS`, la esegue `PieceView.react`/`playReaction`, segno in `.reaction` (`css/style.css`); testata in `tests/reactions.test.mjs` |
| `src/level-data.ts` | I 13 pezzi dalla scena Unity, `JOLLY_COLOR` |
| `src/profiles.ts` | Profili: `findProfile` (`profile=` nome, `~inline`, browser, database, `data/profiles.json`), `encodeProfile`, `DEFAULT_PANEL` |
| `src/profiles-db.ts` | I profili per tutti sul server (tabella `watermarksNT`, `/profiles`, `watermarks-nt.js` in SQLServer): `tableProfiles` (con l'ultima risposta in `localStorage`, `kuedro.profiles.db`), `sendProfile` («Pubblica per tutti»), `removeProfile` |
| `src/db.ts` | Database Unity: `dbQuery(sql)` (POST /query, base64), `DB_URL`, `?db=off` |
| `src/webgl-check.ts` | Importato per primo da `app.ts`, `viewer.ts`, `pezzi.ts`, `build.ts`: senza WebGL va alla stessa pagina di `/webTS` con gli stessi parametri (`webTSUrl`) e ferma lo script; `?nowebgl=1` lo fa apposta |
| `webts/` | **Versione senza WebGL** (`/webTS`): `canvas-renderer.ts` (stesse chiamate di `WebGLRenderer`, disegna su canvas 2D: facce piatte ordinate dal fondo, ombre sul pavimento, logo), `prepare.ts` (facce tagliate a misura di cella), `depth.ts` (profondità per le linee), `raster.ts`, `three.ts` (three.js con il renderer canvas al posto di `WebGLRenderer`), `webgl-check.ts`. `npm run compile` le compila in `webts-js/`, `npm run build` le mette in `dist-webts/`: il resto del gioco è lo stesso codice di `src/` |
| `src/count-worker.ts` | Worker per conteggi e aiuti (`countCovers` fuori dalla pagina) |
| `src/view3d.ts` | Palco 3D condiviso dai viewer: `createStage`, `colorChoice`, `lookOptions`, `syncUrl`, `embedPanel` |
| `src/viewer.ts` + `viewer.html` | (pubblicata in `/viewer` e `/viewerTS`; `src/old-address.ts` ci porta dal vecchio `web/viewer.html`) Una soluzione per figura e ID (`?goal=X&id=N`); «Forma» ha le figure di `goals` e di `goalsNT` (`&table=goalsNT`; `TABLES`, `addChoices`) |
| `src/viewer-print.ts` | «Serigrafia» in viewer.html: scelte (`printBtn`, `printBox`, `logoPick`, `logoDefault`, `printOwn`), `?print=` e `?logocolor=`, e il disegno sui pezzi (`print-decals.ts`) |
| `src/panel-tabs.ts` | Le schede del pannello di viewer.html («Pezzi e colori» `piecesBox`, «Aspetto» `lookBox`, «Serigrafia» `printBox`) |
| `src/piece-colors.ts` | I colori scelti pezzo per pezzo in viewer.html (`PieceColors`, `?piececolors=`; quadratini in `#pieces`, «Azzera colori» `pieceColorsReset`), testata in `tests/piece-colors.test.mjs` |
| `src/pezzi.ts` + `pezzi.html` | I pezzi in 3D (`?piece=X`, `jolly-L3D1`, `tutti`) |
| `src/build.ts` + `build.html` | **Crea una figura** (pubblicata in `/build` e `/buildTS`, che usano gli script di `/web` e `/webTS`), cubo per cubo: tocchi (`tap`, `cellAt`), annulla (`change`/`undo`), ricerca della soluzione (`startCheck`), pannelli (`showState`) |
| `src/db-page.ts` + `db.html` + `css/db.css` | **Il database** (pubblicata in `/db`, usa gli script di `/web`): stato del server e versioni (`showServer`), tabelle, colonne, righe a pagine (`go`), filtri (`showHead`, `setFilters`), indirizzo `?table=&row=&size=&filter.COLONNA=` |
| `src/stats-page.ts` + `stats.html` + `css/stats.css` | **I grafici della ricerca** (pubblicata in `/stats`, usa gli script di `/web`): soluzioni lungo il percorso (`showPath`), postazioni (`showStations`), soluzioni per range (`showYield`), indirizzo `?goal=&by=tries` |
| `src/search-stats.ts` | Da `goalsNT_stats` e `goalsNT_part` ai numeri dei grafici, senza pagina: i range nell'ordine della ricerca (`inOrder`, anche quelli divisi), i tratti (`stretches`), le postazioni; testata in `tests/search-stats.test.mjs` |
| `src/charts.ts` | I grafici SVG di `/stats`: `createChart(box).show(...)`, colonne o linea, valori al passaggio e con le frecce |
| `src/column-filters.ts` | I filtri sotto le colonne di `/db`: da quello che si scrive alla condizione SQL (`conditions`; nelle colonne `hash_` i numeri sono caselle) |
| `src/db-tables.ts` | Le domande di `/db` al server, senza pagina: solo `SELECT` con `/query` (`rowsSql`, `readRows`), più `GET /version` (`server-info.js` in SQLServer) in `checkServer`; testata su un SQLite vero in `tests/db-tables.test.mjs` (`tests/sqlite-server.mjs`) |
| `src/figures.ts` | Le figure del giocatore, senza pagina (testata in `tests/figures.test.mjs`): codice nell'indirizzo (`encodeFigure`/`decodeFigure`), controlli (`partsFit`), elenco in `localStorage` (`kuedro.figures`, `sent` = già sul server), `customGoals` per il gioco (`goal=mia-CODICE&title=NOME`) |
| `src/solution-counts.ts` | Quante soluzioni ha una figura e da dove viene il numero (`SolutionCounts`, `countText`): vale sempre il **database**, poi la **cache** (ultima risposta, `kuedro.counts` in `localStorage`), poi il **file** `goals.json`; testata in `tests/solution-counts.test.mjs` |
| `src/goal-sources.ts` | Le **tabelle** da cui il gioco legge figure e soluzioni (⚙, impostazione `sources`): `goals`, `goalsNT`, `figures`; le righe di `goalsNT` (`newGoals`), quali figure mostra il menu (`shownGoals`) e da che tabella viene ognuna (`originsOf`, sulla carta in `.card__table`) |
| `src/solutions-db.ts` | Le domande al database sulle soluzioni (`/query`): `solutions` per le figure del gioco Unity, `solutionsNT` per le altre, `figure_solutions` se `goalsNT` è spenta o non ha la figura |
| `src/solutions-search.ts` | «Trova le soluzioni» di build.html: prende range della ricerca dal server e li tiene finché non li ha finiti, con un worker per processore (`labour`); ogni pochi secondi manda soluzioni, punto raggiunto e statistiche (`talk`) (`POST /figures/solutions` e `/figures/search`, `figure-search.js` in SQLServer); testo dello stato in `solutionsText`, statistiche in `statsLines`; ricerca completa o no: `searchStatus`, `statusText` |
| `src/cover-search.ts`, `src/figure-search.ts`, `src/search-worker.ts` | La ricerca, **col jolly per ultimo**: prova solo i 12 pezzi fissi, e i 5 cubi che restano devono essere attaccati; scarta subito i buchi che nessun pezzo può riempire (`fits`). È divisa in parti che si fermano, riprendono e si dividono (`plan`, `run`, `split`, testata in `tests/cover-search.test.mjs`); `figure-search.ts` prepara una figura, il worker la esegue. Se cambiano l'ordine della ricerca o le righe di `partialProblem`, alzare `SEARCH_VERSION`: le posizioni salvate sul server non varrebbero più |
| `src/jolly-shapes.ts` | Le forme di 5 cubi: quelle del jolly (`LEVEL.jollyForms`) e quelle che non ha (`OTHERS`), con il nome scritto in `solutionsNT.jollyId`; le soluzioni con una di queste si contano a parte e il gioco non le legge (`JOLLYS_SQL`). **Per dare al jolly una forma nuova**: spostarla da `OTHERS` a `LEVEL.jollyForms` con lo stesso nome; le sue soluzioni ci sono già |
| `src/solution-tally.ts` | Statistiche delle soluzioni: doppioni col jolly uguale a un altro pezzo o con la figura girata (`tests/solution-tally.test.mjs`) |
| `src/search-view.ts` | «Mostra la ricerca»: i pezzi che la ricerca sta provando, al posto dei cubi |
| `src/shared-figures.ts` | Le figure sul server (`GET`/`POST /figures`, `figures.js` in SQLServer): `sharedFigures`, `sendFigure`, `sendUnsent`, `sendSolutions`, `resetSolutions`, `exchangeWork`; nel menu del gioco le aggiunge `addSharedGoals` |
| `src/tags.ts` | I **tag** delle figure: di partenza `Origin` (figure del database Unity) e `Custom` (tutte le altre), gli altri dal server (`/figures/tags`, `figure-tags.js` in SQLServer; ultima risposta in `localStorage`, `kuedro.tags`); quali figure e quali tab mostra il menu (`tagMenu`); testata in `tests/tags.test.mjs` |
| `src/build-goal.ts` | «Livello» e «Autore» di build.html: quelli della figura sul server (`GET` e `PUT /figures/goal`, tabella `goalsNT`) |
| `src/build-tags.ts` | Il riquadro «TAG» di build.html: creare, dare, togliere, eliminare |
| `src/face-print.ts` | **Serigrafia sulle facce** di una figura, senza pagina (testata in `tests/face-print.test.mjs`): i lati (`SIDES`), il codice `front.top~TESTO` (`encodePrint`/`decodePrint`; senza testo il logo; `front(10,-5,150,45)` il disegno spostato e ingrandito, in %, e girato, in gradi (facoltativo): `Place`, controllato anche dal server in `goals-nt.js`), quali caselle si vedono da un lato (`printedSide`). Sta nella figura salvata nel browser e nel link (`&print=`, `printFor` in `figures.ts`) e sul server tra le opzioni della figura (`print` in `opts`). Nel gioco vince, in ordine: indirizzo, figura salvata qui e non ancora sul server, `goalsNT.opts`, ⚙ (`printCode` in `app.ts`) |
| `src/print-decals.ts` | Disegna la serigrafia sui pezzi (`printDecals`): il disegno intero di ogni lato e la parte che cade sulle caselle di un pezzo; inchiostro uguale al logo (`inkMaterial` in `material.ts`). Nel gioco `PieceView.showPrint`: solo sui pezzi messi dove resta una soluzione (`refused`, `unchecked`), e compare brillando (`shine`) |
| `src/print-box.ts` | I comandi per scegliere la serigrafia: riquadro di build.html e riga di ⚙ |
| `src/print-picture.ts` | Il disegno di un lato (logo o testo) alla sua posizione e grandezza, su un canvas |
| `src/print-pads.ts` | In build.html, ogni faccia stampata vista piatta: si trascina, si ingrandisce e si gira il disegno (`printPads`, `.pad[data-side]`) |
| `src/level-options.ts` | **Opzioni fisse di una figura** (colonna `opts` di `goalsNT`, JSON con i nomi delle impostazioni): valgono al posto di quelle generali quando la si gioca e non si salvano tra quelle del giocatore (`FixedOptions`). In `app.ts` sezione «the figure's own options»: 📌 in admin (`.admin__pin`), `adLevel`, `sendOptions` |
| `src/solver.ts` | `findSolution(level, cells)`: cerca una soluzione di una figura nel worker, ripartendo più volte con le posizioni mescolate |
| `src/goal-names.ts` | I nomi mostrati delle figure (`GOAL_NAMES`) |
| `src/embed.ts` | `<div data-kuedro="viewer|pezzi">` diventa un iframe |
| `css/style.css` / `css/viewer.css` | Stili del gioco / dei viewer |
| `data/goals.json` | Le 6 figure del database con soluzione salvata e numero di soluzioni (riserva se il database non risponde), più quelle proprie del gioco (senza `ids`: `inDatabase` in `game.ts`), con tutte le soluzioni in `layouts` |
| `figures/*.txt` | I disegni delle figure proprie del gioco (`RockHorns` = «Rock n' Roll» 🤘): si cambia il disegno e si lancia `npm run compile && node scripts/add-goal.mjs RockHorns` |
| `data/profiles.json` | I profili per tutti che non sono nella tabella `watermarksNT` (se un profilo è lì, vale quello). **MItch lo cambia direttamente su GitHub**: prima di toccarlo rileggilo sempre da `origin/main` (anche `web/data/` e `webTS/data/`) e non rimettere valori vecchi. Se è stato cambiato a mano in `web/` o `webTS/`, la pubblicazione lo riporta in `web-src/` (`scripts/keep-profiles.mjs`) |
| `scripts/` | `compile.mjs` (`src/` → `js/`), `serve.mjs` (server locale), `build.mjs` (copia in `dist/`), `import-goals.mjs` |
| `tests/` | `game.test.mjs`, `figures.test.mjs`, `cover-search.test.mjs`, `solution-tally.test.mjs`, `material.test.mjs`, `raster.test.mjs` (Node), `e2e.mjs` (browser, a sezioni), `fake-db.mjs` |

## Sezioni di `src/app.ts`

Ogni sezione inizia con una riga `// ------` (o `// ----`). Per trovarle: `grep -n "^// --" src/app.ts`.

| Sezione (testo del marcatore) | Cosa c'è |
|---|---|
| `level` | Livello, figure (`loadGoals` più `customGoals`), impostazioni (`SETTINGS`) |
| `renderer` | Renderer, luci, ombre, texture |
| `board` / `piece meshes` | Scatola e pezzi 3D (`PieceView`, logo sul pezzo O, `partyLook`). Voli: `flyIn`/`leaveTray` (dalla carta del vassoio al posto), `updateHome` (ritorno alla carta), velocità in `FLY` |
| `celebration` | Festa a figura finita: `startParty`/`stopParty`, `partyTime` (parte in `refresh()`, il giro della vista in `frame`) |
| `thumbnails scene` / `camera orbit` | Miniature delle carte, `trayPose` (dove un pezzo 3D coincide con la sua carta: partenza e arrivo dei voli), vista orbitale e inquadratura |
| `UI refs` | `select` (un pezzo dal vassoio va intorno alla figura: `game.placeFromTray` + `parkScore`), `toast`, carte del vassoio, forme del jolly, menu figure (`setGoalPanel`) |
| `start again` | Ricominciare a figura finita: `start` (i pezzi già messi all'inizio), `layStart`, `restartWith`, `restart`, `againUi` |
| `challenge` | **Sfida / «Soluzione da giocare»**: `challenge`, `preview`, `loadPreview`, `buildPreview`, `startChallenge`, `endChallenge`, `updateSearchDone`; i numeri di soluzioni in `counts`; comandi (Bottoni/Gesti), colore |
| `settings panel` | Pannello ⚙: ombre, sfondo, aiuti, sensibilità, Ripristina |
| `profiles` | Pannello ridotto (`reduced`, righe `data-set`; senza parametri il gioco è il profilo `semplice`, `?advanced=1` il gioco completo) e versione admin (`ADMIN`, `currentProfile`, `saveEditing`: ogni cambio va nel profilo aperto, di base `semplice`; `admin.changed` / `admin.reset`); `BASE_SETTINGS` = default + profilo |
| `photos of a real board` | **Da una foto**: strati, foto 3/4, angoli, celle, `checkPhoto`, `startPlay` |
| `solutions still possible` | Conteggio soluzioni: worker locale (`countSolutions`) e database (`countFromDb`), `#solCount` |
| `pieces on top of each other` | Cubi rossi sulle caselle condivise (`showOverlap`) |
| `screen options` | Bottoni zoom (`zoomGestureUsed`), «0 / 13», caselle vuote (`showEmptyCubes`, `applyScreen`) |
| `moves (screen relative)` | Spostamenti e rotazioni dai bottoni, `refresh()` (stato, progresso, «Risolto!») è appena sopra |
| `hints` | **Aiuto**: livelli `HINT`, `nextHint`, `namePiece` (quale pezzo), `showPlace`/`showHint` (dove va), worker degli aiuti; livello «Mista»: `mixedHintPiece` in `game.ts` |
| `undo` | **Annulla mossa** (`#undo`, Ctrl+Z): `undo`, `forgetMoves` (nuova partita); una pressione del puntatore = una mossa |
| `test hooks` | `window.kuedroTest` (usato solo dai test) |
| `keyboard and menus` | Tastiera, chiusura menu |
| `canvas gestures` / `mouse gestures` | Tocco e mouse: zone (grandezza fissa sullo schermo: `ZONE`, `zoneRadius`), frecce, il pezzo che segue il puntatore (`turnTo`, `turnBy`, `PieceView.swing` e `slide`; soglie `TURN_*`), trascinamenti, rotazioni a cerchio |
| `pieces kept for the session` | `saveSession` / `restoreSession` (`sessionStorage` per figura, `?fresh`) |
| `frame loop` | `resize`, `frame`, miniature |

## Interfaccia: testo visibile → id

| Dove | Testo / cosa | id |
|---|---|---|
| Barra in alto | logo Kuedro e versione in piccolo, in alto a sinistra, con il bottone della figura SOTTO (`.brandwrap`, grandezza `--logo`; prova: blocco «TRY» in fondo a `css/style.css`, cancellarlo riporta il logo dietro il bottone) (scritta da `scripts/build.mjs`: versione di `package.json` e data; «sviluppo» senza build; sparisce se il menu figure o «Soluzione da giocare» lo coprono: `syncLogo`) | `brandLogo`, `version` |
| | etichetta gialla «🚧 Build · Test · Grow» accanto al logo (si nasconde sotto i pannelli come il logo: `syncLogo`; stile `.wip`) | `wip` |
| | nome figura (apre il menu figure) | `goalBtn`, `goalName` |
| | «0 / 13» pezzi messi | `progress` |
| | ↶ annulla, «Aiuto», ⚙ | `undo`, `hint`, `settingsBtn` |
| | Zoom +/−, ⌂ | `zoomIn`, `zoomOut`, `viewReset` |
| | «Soluzioni nel database…», «N posti vuoti nascosti» | `solCount`, `holes` |
| Fine partita | «Risolto!», frase a sorpresa, info, «Come vuoi ricominciare?»: «Con gli stessi N pezzi», − «Con N pezzi in meno» +, «Da vuoto» (`restart()`; «Gioca ancora» se si era partiti da vuoto), Chiudi | `solved`, `solvedCheer`, `solvedInfo`, `againAsk`, `againSame`, `againLess`, `againFewer`, `againMore`, `again`, `solvedClose`; fuochi: canvas `.party` |
| Menu figure | griglia figure, ✕, «▶ Gioca» (attivo solo con dei pezzi riconosciuti dalle foto: `photo.recognised`), «📷 Importa…», «🧩 Sfida» | `goalPanel`, `goalGrid`, `goalClose`, `goalPlay`, `photoBtn`, `chStart`, `chInfo` |
| | tab dei tag, «Nessuna figura…» | `goalTabs`, `goalNone` (`showGoalTags`) |
| Dialogo **Soluzione da giocare** | pannello, vista 3D, info | `previewPanel` (centrato, la vista 3D si stringe per primi: CSS `#previewPanel`), `pvView`, `pvInfo`, `pvGoal` |
| | ◀ numero ▶ / totale, 🎲 | `pvPrev`, `pvIndex`, `pvNext`, `pvTotal`, `pvRandom` |
| | «Soluzioni esistenti: N · origine dati: …», ricerca completata o no | `pvSource`, `pvSearch` (sempre con `?admin=1`, altrimenti con l'impostazione `searchDone`) |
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
| | Bottoni / Gesti | `ctlButtons`, `ctlGestures` |
| | istruzioni, zone, frecce, fuori → vassoio, salta le rotazioni inutili | `setHelp`, `setZones`, `setArrows`, `setOutToTray`, `setSkipTurns` (`turnsOf` in `app.ts`, `usefulTurns` in `game.ts`) |
| | clic fuori deseleziona, zone solo sul selezionato, cornice blu (nel profilo `semplice` si vedono solo con `?admin=1`) | `setClickOut` (`letGo`), `setZonesOne` (`activePiece`), `setSelFrame` (`PieceView.frame`) |
| | sovrapposizioni: cubi rossi, posto libero quando si lascia il pezzo (solo con `?admin=1`) | `setShowOverlap` (`showOverlap`, `game.sharedCells`), `setFreeOnDrop` (`offOthers`, `game.freePosition`) |
| | il pezzo lasciato dice se la posizione è buona (saltello o scossa) | `setReactions` (`reactions`) |
| | sensibilità, velocità vista, livello aiuti | `setSens`, `setViewSpeed`, `setHints` |
| | distanza tra i pezzi: iniziali / mobile / fissati | `setGapStart`, `setGapMove`, `setGapFixed` |
| | smussatura dei pezzi / fissati | `setBevel`, `setBevelFixed` (`pieceBevel(kind)`; i fissati in `PieceView.update`) |
| | smussatura tonda | `setBevelRound` (uniform `round` di `woodMaterial`, `kTurn` nello shader); nei viewer `roundBtn` |
| | scelta della figura: tag disponibili, visualizza in tab | `setTags` (`tagsOff`: i tag spenti, `showTagSetting`), `setTagTabs` (`tagTabs`) |
| | bottoni zoom, «0 / 13», caselle vuote | `setZoomBtns`, `setProgress`, `setEmptyCells` (scelte con `data-v`) |
| | leggi figure e soluzioni da | `setSources` (`sources`, `showSourceSetting`) |
| | profili (con `?admin=1`), barra del profilo | `adminBox`, `adProfiles`, `adLoad`, `adDelete`, `adName`, `adSave`, `adLink`, `adExport`, `adPublish` («Pubblica per tutti»), `adEditing`, `adStatus`, `profileBar`; ogni riga ha `data-set` |
| | conteggio soluzioni, calcolo locale, ricerca completata, Ripristina | `setSolCount`, `setSolLocal`, `setSearchDone`, `setReset` |
| Pezzo selezionato | nome, stato, «Forma» (jolly), «Vassoio», «Fatto» | `controls`, `pieceName`, `pieceStatus`, `jollyForms`, `toTray`, `done` |
| Jolly | scelta forma: sta in `.spacer`, accanto alla figura (colonna a destra; su telefono una riga sopra i comandi, girato una colonna a sinistra), e `freeArea()` inquadra la figura nel resto; se la figura è piana ci sono solo le forme piane (`jollyChoice` in `game.ts`) | `jollyPanel`, `jollyGrid`, `jollyClose` |
| In basso | vassoio dei pezzi | `tray` |
| **Crea una figura** (`build.html`) | «N / 64», «Parti da…», stato | `count`, `startFrom`, `status` |
| | Aggiungi, Togli, Annulla, Vista | `modeAdd`, `modeRemove`, `undo`, `reset` |
| | «Trova le soluzioni» / «Ferma», stato della ricerca, completata o no | `solve`, `solutions`, `searchDone` |
| | «Azzera soluzioni» (due tocchi) | `clear` (`clearSolutions`) |
| | «Statistiche della ricerca», «Come funziona la ricerca» | `stats` (`statsLines`), `method` |
| | «Mostra la ricerca»: pezzi messi e prove | `watch`, `looking` |
| | «Livello», «Autore» | `level`, `author` |
| | SERIGRAFIA: facce, logo o testo | `printSides` (`data-side`), `printWhat`, `printText`; posizione e zoom `printPads` |
| | TAG: tag della figura, ✕ elimina il tag per tutti, «Crea tag» | `tags`, `tagName`, `tagAdd`, `tagsOff` |
| | nome (è di una forma sola: `followTitle`, `setTitle`; le soluzioni sul server vanno sotto il nome della figura), Salva, Gioca, Copia link, Elimina, «Le mie figure» | `title`, `save`, `play`, `link`, `delete`, `mine` |

## Test: lancia solo quelli che servono

```bash
cd web-src
npm test                                   # logica (Node), ~2 s
npm run build                              # i test browser usano dist/ se c'è: rifarlo dopo ogni modifica!
npm run test:e2e -- --list                 # le sezioni
npm run test:e2e -- sfida                  # una sezione (~30 s invece di ~3 min)
npm run test:e2e -- foto viewer            # "foto" = foto, foto-livelli, foto-angoli, foto-strati
E2E_TIME=1 npm run test:e2e -- mouse       # con i tempi di ogni controllo
E2E_TARGET=webts npm run test:e2e         # gli stessi test su dist-webts/ (/webTS), con WebGL spento
```

In locale: `CHROMIUM_PATH=/opt/pw-browsers/chromium`. I test aprono il gioco con `?advanced=1` (il gioco completo): `open(opzioni, "simple")` apre quello senza parametri. Tutte le sezioni girano 3 alla volta (`E2E_JOBS`).

| Sezione e2e | Cosa copre | Tempo (da sola) |
|---|---|---|
| `telefono-gesti`, `telefono` | apertura su telefono, Bottoni, pezzo fuori, Aiuto, risolvi | ~40 s |
| `quadrato` | scelta figura, dialogo sfida, conteggi database/locale | ~45 s |
| `tastiera`, `mouse` | desktop: tastiera, gesti col mouse | ~5 s, ~40 s |
| `jolly` | la scelta della forma non copre la figura (telefono, girato, desktop) | ~15 s |
| `annulla` | bottone ↶ e Ctrl+Z | ~10 s |
| `volo` | pezzi che volano dalla carta del vassoio al posto e ritorno | ~5 s |
| `impostazioni` | pannello ⚙, salvataggio, parametri URL | ~25 s |
| `aiuto-misto` | livello «Mista» dell'Aiuto | ~10 s |
| `sfida` | «Soluzione da giocare», pezzi già messi (fissi, animati), jolly, database | ~25 s |
| `profili` | Schermo (zoom, 0 / 13, caselle vuote), figure al centro, admin, `profile=` | ~20 s |
| `vuoti` | posti vuoti nascosti, un pezzo alla volta («Fatto»), Aiuto del pezzo scelto, separazione, saltello o scossa del pezzo lasciato | ~10 s |
| `foto`, `foto-livelli`, `foto-angoli`, `foto-strati` | import da foto | ~15–25 s l'una |
| `costruisci` | build.html: cubi, soluzione, salva, tutte le soluzioni, gioca, link | ~15 s |
| `serigrafia` | il disegno sulle facce: build.html, gioco, ⚙ | ~15 s |
| `opzioni-figura` | le opzioni fisse di una figura (`goalsNT.opts`) e 📌 in admin | ~8 s |
| `fonti` | ⚙ «Leggi figure e soluzioni da»: `goals`, `goalsNT`, `figures` | ~5 s |
| `tag` | tag delle figure: build.html, ⚙ e menu, tab | ~10 s |
| `grafici` | stats.html: postazioni, percorso, altra figura | ~2 s |
| `database` | db.html: stato del server, tabelle, righe a pagine | ~2 s |
| `viewer` | viewer.html, embed.js, pezzi.html | ~6 s |

Regola: una modifica tocca di solito una sezione. Lancia quella (più `npm test` se cambi `game.ts`/`photo.ts`); la suite completa la fa la CI sul push.

### Via rapida per le modifiche solo grafiche (CI)

La CI decide da sola quali test nel browser servono (`scripts/test-scope.mjs`, provato in `tests/scope.test.mjs`):
- **rapidi** (~1 min invece di ~8): se il push cambia solo grafica, cioè `css/`, `textures/`, immagini (`.png`, `.jpg`, `.svg`…) e `.md`. Girano le sezioni `telefono-gesti tastiera profili viewer` e, per `/webTS`, `telefono-gesti viewer` (`node scripts/test-scope.mjs --sections [webts]`): il gioco si apre su telefono e desktop senza errori, la disposizione dello schermo, i viewer.
- **completi** in tutti gli altri casi: qualsiasi file in `src/`, `webts/`, `tests/`, `scripts/`, `data/`, `package*.json`, il workflow, oppure le pagine `.html`.
- `[grafica]` nel messaggio del commit (e nel **titolo della PR**, che finisce nel commit di merge su `main`) conta anche le pagine `.html` come grafica, ma mai il codice. Usalo solo se nelle pagine hai toccato aspetto e testi, non id, script o struttura usata da `app.ts`.
- `[completi]` nel messaggio obbliga la suite completa. Nel dubbio: suite completa.

Una modifica grafica va fatta in un solo giro: tutti i ritocchi nello stesso commit/PR, poi in locale `npm run build` e le sezioni rapide.

## Pubblicazione

Push su un ramo → CI (test) → copia in `web_test/` su `main` (condivisa: vince l'ultimo push).
Push su `main` → CI → `https://mitchpisa76.github.io/Kuedro/web/` e la versione senza WebGL `https://mitchpisa76.github.io/Kuedro/webTS/`. Anche `/build` e `/buildTS` (la pagina che crea le figure), `/viewer` e `/viewerTS` (le soluzioni in 3D) `/db` (il database) e `/stats` (i grafici della ricerca) escono solo da `main`. Dettagli nel README e in `.github/workflows/web.yml` (alla radice del repository).
