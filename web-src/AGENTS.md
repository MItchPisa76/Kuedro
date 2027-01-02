# Il gioco web

I percorsi qui sotto partono da `web-src/`. Il gioco è **generico**: niente nomi, SDK o regole di una piattaforma (pubblicità, negozi, codici
stanno in `../distribution/`; il confine è `src/distribution/contract.ts`).

## Dove guardare

| Ti serve | Documento |
|---|---|
| in che file sta una cosa | [docs/file.md](docs/file.md) |
| i moduli del gioco (`src/app/`), ordine e regole | [docs/moduli.md](docs/moduli.md) |
| dal testo che si vede all'id nella pagina | [docs/interfaccia.md](docs/interfaccia.md) |
| quali test lanciare, sezioni del browser, CI | [docs/test.md](docs/test.md) |
| come si gioca, parametri dell'indirizzo | [README.md](README.md) |
| statistiche di Google | [ANALYTICS.md](ANALYTICS.md) |

Sono lunghi: cerca con `grep` la parola che ti serve invece di leggerli interi. Un file, un modulo o un id nuovo va aggiunto al suo documento.

## Regole

- **TypeScript** strict in `src/`; `npm run compile` lo traduce in `js/` (generata, ignorata da git: non modificarla). Dev, test e build compilano da soli, `npm run typecheck` controlla solo i tipi. Le pagine e i test importano `js/…js`. Helper DOM tipati in `src/dom.ts` (`$`, `find`, `kids`).
- **Un modulo, una cosa.** La logica senza pagina in `src/` con il suo test, quello che si vede in `src/app/`. Un modulo di `src/app/` importa solo quelli caricati prima; gli altri con `later.nome()` (`links.ts`).
- **Un file nuovo** va in un modulo di `tests/modules.mjs`, altrimenti ogni sua modifica lancia tutti i test.
- **Un testo nuovo** si scrive in italiano con `t("…")` e si traduce in ogni file di `src/lang/`: `npm test` dice che cosa manca.
- **Una cosa nuova tenuta nel browser** (`kuedro.…`), un servizio esterno o un cookie: prima `src/privacy/` (`tests/privacy.test.mjs` si ferma).
- Il motore di ricerca delle soluzioni ha una versione (`SEARCH_VERSION`): leggere `cover-search.ts` in docs/file.md prima di toccarlo.

## Lavorare

```bash
npm ci
npm run dev                   # http://localhost:8000
npm run test:changed          # solo i test delle parti cambiate (-- --list: dice quali)
CHROMIUM_PATH=/opt/pw-browsers/chromium npm run test:e2e -- sfida    # una sezione del browser, dopo npm run build
```

Chi chiede una modifica può nominare il **testo che vede**, l'**id**, la **pagina** (`index.html` il gioco, `viewer.html`, `pezzi.html`, `build.html`, `db.html`, `stats.html`, `privacy.html`) o il **modulo**.

## Pubblicazione

Push su un ramo: test, poi copia in `web_test/` (condivisa, vince l'ultimo push). Push su `main`: test, poi
https://mitchpisa76.github.io/Kuedro/web/ e `/webTS`, `/build`, `/viewer`, `/db`, `/stats`, `/admin`. Prima di pubblicare
`../distribution/dress.mjs` aggiunge pubblicità, codici e pacchetti del sito, se ce ne sono di accesi.
