# Test: lancia solo quelli che servono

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
| `offerte` | una copia distribuita: pubblicità, codici, pacchetti, video per un aiuto (i tre file li inventa il test) | ~80 s |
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
