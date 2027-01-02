# Kuedro: istruzioni per chi ci lavora (persone e AI)

Rispondi in italiano. Testi del gioco, documenti e commit in italiano, commenti nel codice in inglese.
`CLAUDE.md` rimanda a questo file: le regole si scrivono solo in `AGENTS.md`, una volta.

Il progetto è diviso in due parti che si parlano solo con tre file (sotto). Chi lavora in una non deve toccare l'altra.

| Parte | Cartella | Che cosa fa | Leggi |
|---|---|---|---|
| **Gioco** | `web-src/` | Il gioco e le sue pagine. Generico: non sa su quale piattaforma gira | [web-src/AGENTS.md](web-src/AGENTS.md) |
| **Distribuzione** | `distribution/` | Piattaforme, pubblicità, codici sconto, pacchetti di livelli, e il loro editor | [distribution/AGENTS.md](distribution/AGENTS.md) |
| WordPress | `wordpress/` | Il plugin che mette nelle pagine le viste del viewer | [wordpress/README.md](wordpress/README.md) |
| Pubblicazione | `.github/workflows/` | `web.yml`: test, build, pubblicazione del sito | l'inizio del file |

Altri repository: **Kuedro_private** (Unity, e il workflow dei pacchetti per le altre piattaforme), **SQLServer** (il server del
database), **game-distribution-template** (il template privato, comune a tutti i giochi, che controlla e carica i pacchetti).

## Il confine tra gioco e distribuzione

Accanto a una copia distribuita del gioco ci sono `distribution-config.json` (che cosa è acceso), `offers.json` (pubblicità
nostre, codici, pacchetti) e, se serve, `host.js` (l'SDK della piattaforma). Il contratto è
`web-src/src/distribution/contract.ts`. Senza quei file parte il gioco di sempre.

- **Nel gioco** mai il nome, l'SDK o una regola di una piattaforma. Il gioco dice *quando* può esserci una pubblicità, la distribuzione *quale*.
- **Nella distribuzione** mai regole del gioco: una figura si controlla con il codice del gioco già costruito.
- Se cambia il contratto si cambiano insieme `contract.ts`, `distribution/rules.mjs` e i due test.
- Tutti questi file sono pubblici: **mai segreti**, mai un codice sconto in chiaro. Le chiavi stanno nei GitHub Secrets.

## Cose da non toccare

- `web/`, `webTS/`, `web_test/`, `admin*/`, `build*/`, `db/`, `stats*/`, `viewer*/`: le scrive la CI, non si modificano a mano.
- La vecchia build Unity (`Build/`, `TemplateData/`, `Data/`, `StreamingAssets/`, `index.html` alla radice): si ignora sempre.
- `web-src/data/profiles.json` e i file di `distribution/*.json` li cambia anche MItch da GitHub: rileggerli da `main` prima di modificarli.

## Come si consegna

Un ramo, una pull request, test passati, poi il merge su `main` (MItch lo vuole senza conferma) e un controllo che il sito sia aggiornato:
https://mitchpisa76.github.io/Kuedro/web/. Più AI possono lavorare insieme: modifiche piccole, in una parte sola, e prima di
pubblicare unire `main` nel proprio ramo, mai riscriverne la storia.
