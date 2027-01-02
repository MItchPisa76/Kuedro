# Interfaccia: testo visibile → id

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
| | solo in una copia distribuita: la pubblicità nostra, «🎟 Hai un codice?» | `menuAd`, `codeBtn` |
| Offerte (solo in una copia distribuita) | pubblicità nostra, pacchetto da sbloccare, codice, video per un aiuto | `offer` (bottoni con `data-choice`) |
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
