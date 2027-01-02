# La distribuzione di Kuedro

Che cosa ha il gioco su ogni piattaforma: pubblicità, codici sconto, pacchetti di livelli. Il gioco (sorgente nel repository privato Kuedro_private) non ne sa nulla:
trova accanto a sé i file descritti in `contract.ts`. Oggi è tutto spento, e il sito è il gioco di sempre.

**Editor**: https://mitchpisa76.github.io/Kuedro/distribution/editor/ . Si sceglie e si preme «Pubblica sul sito»: il
server del gioco (SQLServer, `publish.js`) scrive i file cambiati in questa cartella. Se il server non può, l'editor li fa scaricare, da caricare su GitHub. Chiede lo stesso login di `/build` e `/admin` (`web/js/gate.js`), ma è solo una porta: i file JSON sono pubblici, e chi li può cambiare lo decidono GitHub e il server. I token stanno solo sul server.
In locale: `python3 -m http.server` nella cartella del repository e poi `/distribution/editor/?db=off` (senza login).
Dopo il caricamento su `main` il sito si aggiorna da solo (`.github/workflows/distribution.yml`).

| File | Che cosa c'è | Chi lo scrive |
|---|---|---|
| `game.json` | che cosa offre il gioco: moduli con le impostazioni, pacchetti | a mano; i pacchetti l'editor |
| `distribution.json` | che cosa si è scelto per ogni piattaforma | l'editor |
| `offers.json` | pubblicità personali, codici (solo l'impronta), pacchetti con le figure, livelli del pacchetto base di ogni piattaforma, dispositivi | l'editor |
| `rules.mjs` | **le regole**: che cosa ammette ogni piattaforma (`PLATFORMS`), i controlli, che cosa riceve il gioco (`offersFor`) | a mano |
| `contract.ts` | che cosa si aspetta il gioco | la CI di Kuedro_private: si cambia là, in `web-src/src/distribution/` |
| `hosts/<piattaforma>.js` | l'SDK della piattaforma dietro un'interfaccia uguale per tutte (`createHost`) | a mano |
| `dress.mjs` | aggiunge i file a una copia già costruita del gioco, o li aggiorna | |
| `only-base.mjs` | toglie le estensioni da una copia di questi file, per il pacchetto del solo gioco base | |
| `assemble.mjs` | una cartella per ogni piattaforma accesa, con dentro la versione senza WebGL (`canvas2d/`) | |
| `editor/` | la pagina dell'editor, senza compilazione; `levels.js`: l'elenco di tutti i livelli con i tag, letto con i moduli del gioco pubblicato (`web/js/`); `figure-picture.js`: la piccola immagine di una figura; `level-facts.js`: la difficoltà di base (`web/js/difficulty.js`) e i tag accanto al nome; `publish.js`: le richieste al server per pubblicare | a mano |

`game.json` e `distribution.json` hanno la forma di **game-distribution-template**, che li ricontrolla e fa i pacchetti
(`distribute.yml` in Kuedro_private). Quella forma non si cambia qui.

## Piattaforme

| | Pubblicità della piattaforma | Pubblicità personali | Link a un negozio |
|---|---|---|---|
| Sito | no: servono un account, il consenso e `hosts/web.js` | sì | sì |
| itch.io | no | sì, non invadenti | sì |
| CrazyGames | sì, SDK v3, dal lancio completo | vietate | vietati |

**Una piattaforma nuova**: la riga in `PLATFORMS` con le sue regole lette dalla sua documentazione, `hosts/<id>.js` se ha una pubblicità sua
(non lancia mai errori: senza SDK risponde `unavailable`), `target` se ha una pagina da indicare, la sua voce in `distribution.json`. Il template deve già conoscerla (`platforms.json`).

## Pacchetto base ed estensioni

Sono due parti distinte, che si pubblicano anche una alla volta (`joinParts` in `rules.mjs`): il **pacchetto base** (piattaforme, i livelli di ognuna, pubblicità, codici)
e le **estensioni** (i pacchetti, e dove vanno). Il gioco costruito del sito lo pubblica la CI di Kuedro_private. Per itch.io l'editor avvia
`distribute.yml` di Kuedro_private, con il solo pacchetto base o con le estensioni; CrazyGames si carica a mano.

I livelli del pacchetto base di una piattaforma stanno in `bases` di `offers.json`; scelti uno per uno (`figures`) o quelli di un pacchetto già fatto (`bundle`, e lo seguono se cambia). Una piattaforma che lì non c'è ha tutti quelli del gioco, e le figure
create con `/build`. Con una scelta il gioco mostra solo quelli, liberi, e quelli delle estensioni: un livello del gioco tolto dalla base e messo
in un'estensione bloccata si sblocca con quella.

## Dispositivi

La scheda Web / Android / iOS dell'editor, sul modello di quella di PairOrBoom (MItch, 2027-01-02): stessi nomi (`steer`, `hold`, `title`, `full`, `tip`), con `figure` al posto
di `balls`. Sta in `devices` di `offers.json`, vale su tutte le piattaforme, e un dispositivo che manca è come sempre. Regole e valori di base in `rules.mjs` (`DEVICE_OPTIONS`,
`USUAL_DEVICE`), nel gioco `src/app/device.ts`. Il template non l'ha ancora: se nasce lì, si passa a quella.

## Da dove arrivano le pubblicità personali

Oggi da `ownAds` di `offers.json`, e si cambiano con l'editor. Passeranno al catalogo comune e privato di game-distribution-template (`catalog/ads.json`,
lo cura ChatGPT): **si passa solo quando lo dice MItch**. Il sito non può leggere un repository privato, quindi ne usa una copia in
`ads/<piattaforma>.json`, nella forma che dà `catalog/ads.mjs`. Per passare:

1. avviare a mano `ads.yml` di Kuedro_private, che scrive le copie qui (e rifarlo a ogni cambio del catalogo);
2. mettere `"adsFrom": "catalog"` in `offers.json`. Togliendolo si torna a `ownAds`.

Che cosa legge chi lo decide solo `adsOf` in `rules.mjs`; il gioco riceve la stessa forma e non si tocca. Se una copia manca ci si ferma, non si torna a quelle vecchie.

## Limiti da sapere

- **itch.io**: un gioco nel browser prende solo offerte libere (https://itch.io/docs/creators/html5) e non ha contenuti aggiuntivi da vendere a parte: le estensioni stanno dentro il gioco.

- **Codici**: il gioco li controlla nel browser. Un codice vale per chiunque lo conosca, quante volte vuole; chi sa programmare può aggirarlo. Codici che valgono una volta sola vogliono il server.
- **Un codice tolto dal file** non dà più niente nemmeno a chi l'ha già usato; uno scaduto sì.
- **Sconti in percentuale**: il gioco non vende. Il codice apre la pagina del negozio dove lo sconto c'è già.
- **Pacchetti**: solo inclusi nel gioco; «da scaricare» del template non c'è ancora, e si ferma dicendolo.
- **Una figura bloccata** non è segreta: il suo codice è nel file, e `/build` può ricrearla.

## Prove

`node --test distribution/distribution.test.mjs` (anche in CI, a ogni push): prova con il gioco pubblicato in `web/`, o con quello in `GAME`.
Nel browser le prova il repository privato: `npm run test:e2e -- offerte` in `web-src/`.
