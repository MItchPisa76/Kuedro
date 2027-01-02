# Kuedro: istruzioni per chi ci lavora (persone e AI)

Rispondi in italiano. Testi, documenti e commit in italiano, commenti nel codice in inglese.
`CLAUDE.md` rimanda a questo file: le regole si scrivono solo in `AGENTS.md`, una volta.

Questo repository è **pubblico**: il sito e la distribuzione del gioco. Il sorgente del gioco è nel repository privato
**MItchPisa76/Kuedro_private**, in `web-src/`, e non va mai copiato qui. Chi lavora in una parte non deve toccare l'altra.

| Parte | Dove | Che cosa fa | Leggi |
|---|---|---|---|
| **Distribuzione** | `distribution/` | Piattaforme, pubblicità, codici sconto, pacchetti di livelli, e il loro editor | [distribution/AGENTS.md](distribution/AGENTS.md) |
| **Gioco** | Kuedro_private, `web-src/` | Il gioco e le sue pagine. Generico: non sa su quale piattaforma gira | `AGENTS.md` di quel repository |
| WordPress | `wordpress/` | Il plugin che mette nelle pagine le viste del viewer | [wordpress/README.md](wordpress/README.md) |
| Sito | `web/`, `webTS/`, … | Il gioco costruito: lo scrive la CI di Kuedro_private | |

`.github/workflows/distribution.yml` prova la distribuzione e, da `main`, la dà subito al gioco pubblicato. Altri repository:
**SQLServer** (il server del database), **game-distribution-template** (il template privato, comune a tutti i giochi, che controlla e
carica i pacchetti per le altre piattaforme).

## Il confine tra gioco e distribuzione

Accanto a una copia distribuita del gioco ci sono `distribution-config.json` (che cosa è acceso), `offers.json` (pubblicità
nostre, codici, pacchetti) e, se serve, `host.js` (l'SDK della piattaforma). Il contratto è `distribution/contract.ts`.
Senza quei file parte il gioco di sempre.

- **Nel gioco** mai il nome, l'SDK o una regola di una piattaforma. Il gioco dice *quando* può esserci una pubblicità, la distribuzione *quale*.
- **Nella distribuzione** mai regole del gioco: una figura si controlla con il codice del gioco già costruito.
- Il contratto si cambia in Kuedro_private (`web-src/src/distribution/contract.ts`; la copia di qui la scrive la CI) insieme a
  `distribution/rules.mjs` e ai due test, con un ramo dallo **stesso nome** nei due repository. Si unisce prima la pull request di qui.
- Tutti questi file sono pubblici: **mai segreti**, mai un codice sconto in chiaro. Le chiavi stanno nei GitHub Secrets.

## Cose da non toccare

- `web/`, `webTS/`, `web_test/`, `admin*/`, `build*/`, `db/`, `stats*/`, `viewer*/`: le scrive la CI, non si modificano a mano.
  Solo MItch cambia a volte `web/data/profiles.json`: la pubblicazione tiene la copia più recente.
- La vecchia build Unity (`Build/`, `TemplateData/`, `Data/`, `StreamingAssets/`, `index.html` alla radice): si ignora sempre.
- I file di `distribution/*.json` li cambia anche MItch da GitHub: rileggerli da `main` prima di modificarli.

## Come si consegna

Un ramo, una pull request, test passati, poi il merge su `main` (MItch lo vuole senza conferma) e un controllo che il sito sia aggiornato:
https://mitchpisa76.github.io/Kuedro/web/. Più AI possono lavorare insieme: modifiche piccole, in una parte sola, e prima di
pubblicare unire `main` nel proprio ramo, mai riscriverne la storia.
