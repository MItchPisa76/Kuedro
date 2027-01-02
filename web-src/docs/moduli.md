# I moduli del gioco (`src/app/`)

Si caricano nell'ordine di `src/app.ts` e ognuno importa solo quelli **prima** di lui. Per chiamare una funzione di uno che viene **dopo**: `later.nome()` (`links.ts`; chi la offre la dà con `provide` in fondo al file). Quello che più moduli **cambiano** sta in `state` (`state.ts`: `state.selected`, `state.mono`, `state.drag`…). `tests/scope.test.mjs` controlla l'ordine.

| Modulo | Cosa c'è |
|---|---|
| `language` | La lingua e il suo menu (`#lang`); i moduli con dei testi prendono `t` da qui, così aspettano le parole |
| `distribution` | Che cosa accompagna una copia distribuita (`config`, `offers`, `host`) e che cosa danno i codici usati (`gifts`, `useCode`) |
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
| `offer-window`, `bundles` | La finestra delle offerte (`#offer`, `showOffer`); i pacchetti di livelli da sbloccare (`isLockedGoal`, `openBundle`) e la richiesta di un codice (`askCode`) |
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
| `ads` | **Quando si vede una pubblicità**: tra due partite (`beforeNextGame`: prima quella della piattaforma, poi una nostra), nel menu (`showMenuAd`), un video per un aiuto in più (`offerHint`); dice alla piattaforma quando si gioca |
| `frame` | `resize`, `frame`, miniature |
| `test-hooks` | `window.kuedroTest` (usato solo dai test) |
| `session` | `saveSession` / `restoreSession` (`sessionStorage` per figura, `?fresh`), avvio della pagina |
