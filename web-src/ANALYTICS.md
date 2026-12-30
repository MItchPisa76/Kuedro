# Come giocano i giocatori: Google Analytics

Il gioco racconta a Google Analytics 4 come va ogni partita: solo in `/web` e `/webTS`, solo a chi accetta. Il codice: `src/play-log.ts` (quali eventi e con quali
numeri), `src/app/play-stats.ts` (che cosa succede nel gioco), `src/analytics.ts` (Google e l'ID), `src/consent.ts` e `src/app/consent-bar.ts` (il consenso).

## Accenderlo

1. Su [analytics.google.com](https://analytics.google.com): Amministrazione → Crea → Proprietà, poi uno **stream di dati Web** con l'indirizzo `https://mitchpisa76.github.io/Kuedro/web/`.
2. Copiare l'**ID misurazione** (`G-…`) in `MEASUREMENT_ID` di `src/analytics.ts`. Finché è vuoto non si carica niente di Google, nessuno vede la domanda e l'informativa non ne parla.
3. Aggiornare `UPDATED` in `src/privacy/facts.ts` al giorno in cui si accende.
4. In Amministrazione: accettare i termini sul trattamento dei dati, lasciare spento Google Signals, e in «Conservazione dei dati» scegliere **14 mesi** (l'informativa dice al massimo 14; se restano i 2 mesi predefiniti, le esplorazioni vedono solo quelli).
5. Creare le definizioni personalizzate qui sotto. **Valgono solo da quando si creano**: conviene farlo lo stesso giorno. I dati compaiono dopo 24-48 ore.

Per vedere gli eventi senza Analytics: aprire il gioco con `?ga=debug` e guardare la console del browser. In locale `?ga=G-TEST` prova tutto il giro, con la domanda.

## Gli eventi

| Evento | Quando |
|---|---|
| `level_start` | Parte una partita: «Gioca», «Ricomincia», o il primo pezzo preso nel gioco libero |
| `piece_placed` | Un pezzo lasciato in un posto della figura |
| `level_win` | «Risolto!» |
| `level_leave` | Partita non finita: pagina chiusa o non più in vista, o un'altra partita |
| `level_return` | Il giocatore è tornato sulla partita lasciata: ha gli stessi numeri del suo `level_leave` |
| `level_next` | Che cosa sceglie dopo «Risolto!» |

Una pagina chiusa e una app cambiata per un momento all'inizio sono uguali: per questo **abbandoni = `level_leave` − `level_return`**.

## Le definizioni da creare

Amministrazione → Visualizzazione dei dati → Definizioni personalizzate. **Dimensioni** (ambito: evento):

| Parametro | Che cosa dice |
|---|---|
| `level_name` | La figura (`player_figure` = creata da un giocatore, senza il suo nome) |
| `play_mode` | `challenge` (sfida), `photo` (da una foto), `free` (figura vuota) |
| `pieces_start` | Pezzi già messi all'inizio, `00`-`12` |
| `controls` | Come si muovono i pezzi, a inizio partita: `gesti`, `bottoni`, `sketchup` |
| `pieces_placed` | Pezzi al loro posto in quel momento |
| `time_band` | Tempo di gioco a fasce, da `00-01 min` a `40+ min` |
| `piece` | Il pezzo, solo in `piece_placed` |
| `attempt` | Quale tentativo è per quel pezzo: `1` il primo posto provato |
| `left_for` | `page`, `new_game`, `other_figure`, `solution_shown` («Mostra la soluzione») |
| `next_choice` | `same` (stessi pezzi), `fewer` (meno pezzi), `empty` (da vuoto), `new_game`, `other_figure`, `close` (chiude e guarda) |

**Metriche** (unità: secondi; `hints` standard):

| Parametro | Che cosa dice |
|---|---|
| `seconds` | Tempo di gioco dall'inizio della partita |
| `piece_seconds` | Tempo per quel pezzo: da quello messo prima (o dall'inizio) |
| `hints` | Aiuti chiesti fino a quel momento |

Il tempo non conta con un menu aperto, con la pagina non in vista o dopo 2 minuti senza toccare niente. Le metriche in Analytics sono **somme**: per la media si
divide per «Conteggio eventi», con una [metrica calcolata](https://support.google.com/analytics/answer/14166471) o a mano.

## Le domande

Esplora → Formato libero. In ognuna si filtra per «Nome evento».

| Domanda | Righe | Eventi e valori |
|---|---|---|
| Quanto tempo passano sui livelli | `level_name` | `level_win` e `level_leave`: somma di `seconds` ÷ conteggio |
| Quanto impiegano per ogni pezzo | `piece` | `piece_placed`: `piece_seconds` ÷ conteggio. Quanti posti provano: `attempt` |
| Dopo quanto tempo abbandonano | `time_band` (o `pieces_placed`) | Conteggio di `level_leave` − `level_return` |
| Se continuano alla fine | `next_choice` | Conteggio di `level_next` senza `close`, ÷ `level_win`. Il resto si è fermato lì |
| Quanti lo completano, per pezzi iniziali | `pieces_start` | Colonne «Nome evento»: `level_win` ÷ `level_start` |

## Per dispositivo

Gli eventi sono gli stessi su telefono, tablet e computer, anche nella versione senza WebGL. Per confrontarli basta aggiungere una di queste come colonne o come filtro
a qualsiasi rapporto; Analytics le ha già, non vanno create:

- **Categoria del dispositivo**: `mobile`, `tablet`, `desktop`;
- **Sistema operativo**, **Browser**, **Risoluzione dello schermo**;
- **Percorso pagina**: `/Kuedro/web/` con WebGL, `/Kuedro/webTS/` senza.

Con `controls` si vede anche se su un tipo di dispositivo i pezzi si mettono meglio con i gesti o con i bottoni.
La stessa persona su telefono e computer conta come due utenti: il gioco non ha un account che li unisca.

## Limiti da ricordare

- Si contano solo i giocatori che accettano: le percentuali valgono per loro, i totali sono più bassi del vero.
- `piece_placed` dice che il pezzo sta in un posto della figura, non che sia quello giusto: lo si vede dai tentativi e da `level_win`.
- Se il browser si chiude di colpo (batteria, memoria) l'ultimo `level_leave` può mancare. Un `level_start` senza nessuno degli altri è comunque un abbandono.
- Le partite cominciate prima del sì si contano dal sì, ma i pezzi già messi fino a lì non hanno il loro evento.
