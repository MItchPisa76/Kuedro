# Kuedro — prototipo in TypeScript (three.js)

Versione web del puzzle, senza Unity: HTML, CSS e TypeScript a moduli. Il sorgente è in `src/*.ts`; `npm run compile` lo traduce in JavaScript in `js/` (cartella generata, non nel repository), che è quello che le pagine caricano.
Usa i pezzi, i colori, i materiali e le luci del progetto Unity (scena `TestNewE`).

## Sotto-progetto

Il sorgente è in `web-src/` del repository pubblico **MItchPisa76/Kuedro**: ha il suo `package.json`, i suoi test e il suo workflow (`.github/workflows/web.yml`).
Le cartelle `web/` e `web_test/` del repository sono la versione pubblicata (costruita dalla CI): non si modificano a mano.
Il gioco non ha dipendenze: three.js è già in `vendor/`. Node (20 o più) serve per gli strumenti e per compilare il TypeScript.

```bash
cd web-src
npm install          # TypeScript, tipi di three.js e Playwright
npm run compile      # src/*.ts -> js/ (lo fanno da soli dev, test e build)
npm run typecheck    # solo il controllo dei tipi
npm run dev          # server locale su http://localhost:8000 (stampa anche l'indirizzo per il telefono)
npm test             # test della logica, senza browser
npm run build        # copia il gioco in dist/, pronto per un hosting statico
npm run test:changed # solo i test delle parti cambiate da main (tests/modules.mjs)
npm run test:e2e     # prova nel browser: telefono e desktop, risolve il puzzle seguendo Aiuto
npm run test:e2e -- sfida   # solo una sezione dei test browser (elenco: npm run test:e2e:list)
npm run check        # tutto insieme
```

Al primo uso del test nel browser serve anche `npx playwright install chromium`.
I test nel browser sono divisi in sezioni (telefono, mouse, impostazioni, sfida, foto, viewer, ...) che girano 3 alla volta (`E2E_JOBS`); la mappa del codice è in [docs/file.md](docs/file.md), quella delle sezioni in [docs/test.md](docs/test.md).
Dopo `npm run compile` va bene qualsiasi server web, per esempio `python3 -m http.server 8000` dentro `web-src/` (i moduli JavaScript non partono da `file://`).

`npm run build` sovrascrive i file in `dist/` ma non cancella quelli vecchi: se togli un file dal gioco, svuota `dist/` a mano.
Su GitHub, ogni push che tocca `web-src/` esegue i test e allega `dist/` alla run come artefatto `kuedro-web`.

### Pubblicazione

Ogni push su `main` che tocca `web-src/`, dopo che i test sono passati, copia il gioco costruito nella cartella `web/` di `main`. Il sito GitHub Pages lo serve a `https://mitchpisa76.github.io/Kuedro/web/`.
Un push su un altro ramo lo copia invece in `web_test/` (sempre su `main`), per provarlo prima del merge: `https://mitchpisa76.github.io/Kuedro/web_test/` (vince l'ultimo push).
Si può anche lanciare a mano da *Actions > Web game > Run workflow*.
Usa il token del workflow (`GITHUB_TOKEN`, permesso `contents: write`): non serve nessun secret. Cambiano solo `web/` o `web_test/`: la build Unity resta com'è.

## Come si gioca

- **Vassoio in basso:** tocca un pezzo per prenderlo: si posa sul tavolo **intorno alla figura** (mai dentro), nel posto libero più vicino a chi guarda; poi lo porti tu al suo posto.
- **MUOVI:** ◀ ▶ ▲ ▼, più *Lontano* e *Vicino*. Le direzioni seguono lo schermo; tenendo premuto il movimento si ripete.
- **RUOTA:** *gira* (attorno alla direzione di vista), *inclina* (in su o in giù), *volta* (a sinistra o a destra), a passi di 90°.
- **Jolly:** tocca la carta JOLLY, poi scegli una delle 16 forme. Il pulsante *Forma* riapre la scelta.
- **Vassoio / Fatto** rimettono via o deselezionano il pezzo; per deselezionare basta anche un clic (o un tocco) fuori dai pezzi. **Aiuto** mostra dove può andare un pezzo (una sagoma trasparente). Per ricominciare: a figura finita «Risolto!» chiede come (con gli stessi pezzi già messi all'inizio, con N in meno scelti con − e +, o da vuoto; se si era partiti da vuoto c'è solo «Gioca ancora»), o un'altra figura dal menu.
- **Camera:** trascina con un dito per girare attorno al cubo, pizzica o usa la rotella per lo zoom.
- **Comandi «Gesti»** (di base, anche sul telefono; si sceglie nelle Impostazioni ⚙, «Muovere i pezzi: Bottoni / Gesti / SketchUp», oppure con `?controls=gesti` o `?controls=bottoni`): i bottoni MUOVI e RUOTA spariscono e i pezzi si muovono con il mouse.
  - **Centro o bordo**: un pezzo preso vicino al centro (meno del 45% del suo raggio sullo schermo) si sposta; preso sul bordo ruota. Il cursore lo dice: frecce in croce al centro, freccia curva sul bordo.
  - **Le zone si vedono**: passando sopra un pezzo compaiono il cerchio azzurro «sposta» (il centro) e l'anello giallo tratteggiato «ruota» intorno; quella sotto il puntatore si accende. Mentre si trascina, un punto segna dove il pezzo è tenuto e lo segue, con una linea tratteggiata fino al puntatore.
  - **Solo gesti ben distinti**: per ognuno dei 3 assi della griglia si calcola la direzione che dà sullo schermo (il passo di una casella per lo spostamento, il percorso del punto preso per un quarto di giro). Se da questa vista uno si vede appena (meno del 35% del più lungo) o va quasi come un altro (meno di 25° di differenza), resta solo quello che si vede meglio. Il trascinamento segue quello più vicino.
  - **Trascina dal bordo**: compaiono i percorsi delle rotazioni possibili (archi tratteggiati con la freccia, due versi per asse). Seguendone uno il pezzo gira con il puntatore, alla stessa velocità (come una palla sotto la mano; come un volante se l'asse punta verso chi guarda) e per quanti giri si vuole; il percorso scelto è giallo e vale finché il pulsante resta premuto. Lasciandolo va alla posizione più vicina: basta un terzo del giro per andare avanti, meno con un gesto veloce.
  - **Trascina dal centro**: compaiono le frecce degli spostamenti possibili; il pezzo va di casella in casella lungo la freccia più vicina alla direzione del trascinamento (quella scelta è gialla). Se il puntatore si allontana da quella linea (in diagonale o in curva) si aggiunge un secondo asse, e il pezzo resta sotto il puntatore. I due assi restano gli stessi finché il pulsante è premuto: tornando al punto di partenza il pezzo torna com'era. Con «Spostamento su un solo asse» (`oneAxis`) il secondo asse non c'è mai. Maiusc conta solo prima del primo passo.
  - **Maiusc + trascina**: avanti e indietro, lungo l'asse della griglia più vicino alla direzione della vista (in su: lontano).
  - **Tasto destro e un cerchio attorno al pezzo**: un quarto di giro ogni quarto di cerchio, attorno all'asse della griglia più vicino alla direzione della vista; un anello tratteggiato mostra il gesto. Su uno schermo touch due dita che ruotano fanno lo stesso. Per gli altri assi basta girare la vista.
  - **Doppio clic** sul pezzo: un quarto di giro in senso orario (con Maiusc nell'altro verso).
  - **Trascina una carta** in su, fuori dal vassoio: il pezzo arriva sotto il puntatore. Un clic sulla carta funziona come prima.
  - **Lontano dalla scatola**: un pezzo appena fuori resta sul tavolo (segnato «fuori»); torna nel vassoio quando, già fuori, viene allontanato di almeno altri 3 passi, oppure portato fuori dalla visuale (con i gesti: quando lo si lascia; con i bottoni: subito).
  - Trascinare fuori dai pezzi ruota la vista, la rotella fa lo zoom; la tastiera funziona sempre.
  - Anche sul telefono si parte con i gesti (un dito trascina, due dita ruotano); i bottoni si scelgono nelle Impostazioni o con `?controls=bottoni`. Una scelta fatta prima resta salvata.
- **Comandi «SketchUp»** (`?controls=sketchup`): come i gesti, ma il pezzo si sposta lungo **una direzione alla volta**.
  - **Con il mouse**: un clic prende il pezzo, che poi segue il mouse senza tenere premuto, lungo la linea colorata (rosso e verde: gli assi del piano; blu: su e giù; un'etichetta dice la direzione). **Ogni clic**, ovunque sulla scena, passa alla direzione dopo: destra e sinistra, avanti e indietro, su e giù; il clic dopo toglie il movimento e il pezzo resta **fermo** dov'è. Da fermo: un clic al centro lo fa muovere di nuovo, sull'anello lo fa ruotare, fuori lo lascia. **Clic destro**, Esc o «Fatto» lasciano il pezzo.
  - **Con il dito**: trascinando il pezzo si va lungo la linea, un tocco vale come un clic, «Fatto» lascia il pezzo.
  - Una direzione vista quasi di punta si segue muovendo il mouse in su (lontano, o in alto). Il pezzo che segue il mouse non si allontana mai tanto da tornare nel vassoio.
  - **Rotazioni**, con lo stesso giro: dall'anello del pezzo fermo (o con la barra spaziatrice, in ogni momento) il pezzo gira con il mouse attorno a un asse, segnato da un cerchio colorato; ogni clic passa all'asse dopo (volta, inclina, gira: sempre tutti e tre) e il quarto lo ferma.
  - Si ruota anche dal bordo, con il tasto destro in cerchio, due dita o tastiera, come con i gesti. ↶ annulla tutta la strada fatta tra due clic.
- **Tastiera:** frecce, PagSu e PagGiù per muovere; Q/E, R/F, A/D per ruotare; Esc per Fatto, Backspace per Vassoio, H per Aiuto, Ctrl+Z per annullare. Si cambiano in ⚙ «Tastiera».

Un pezzo fuori dal cubo o sovrapposto a un altro diventa semitrasparente con il bordo rosso.
La figura è risolta quando tutte le sue 64 celle sono occupate.

## Da una foto: c'è una soluzione?

Tutto parte dal menu delle figure, in tre passi:

1. si tocca la figura che si sta costruendo con il gioco vero (la pagina si ricarica con il menu ancora aperto);
2. «📷 Importa i pezzi dalle foto»: foto, «Controlla», poi «▶ Gioca con questi pezzi» mette sul tavolo i pezzi del gioco vero (gli altri restano nella scatola);
3. «▶ Gioca» chiude il menu e si continua la partita (anche senza foto, da zero).

1. **Una foto dall'alto**, anche a metà partita (sul telefono anche la fotocamera). Si portano i 4 pallini sugli angoli: la foto viene raddrizzata sulla griglia (una omografia, `src/photo.ts`), ogni casella campionata al centro, i colori divisi in due gruppi; il più saturo (il legno colorato) conta come «pezzo». Le caselle con un pezzo diventano verdi.
   Anche dall'alto gli angoli si mettono da soli (il quadrilatero più grande nel contorno dei pezzi; per il triangolo, il triangolo più grande completato a parallelogramma, con il verso della griglia che combacia meglio).
2. **Correggere**: un tocco su una casella la cambia; «Inverti» scambia piene e vuote; «Ruota griglia» gira la griglia di un quarto (la riga gialla è la prima riga); «Rileva» rifà il riconoscimento; «Pulisci» toglie foto e caselle. Senza foto la griglia è vuota e le caselle si segnano a mano.
3. **Figure su più livelli** (cubo, piramide, prisma, tre cubi): foto **di tre quarti**, da 2 o 3 angoli diversi («Aggiungi foto 3/4», una scheda per foto). In ogni foto si portano i 4 pallini sugli angoli della base della figura, sul tavolo, in senso orario visti dall'alto (con «Ruota griglia» se l'angolo 1 non è quello giusto).
   - **La fotocamera**: dai 4 angoli della base, con i pixel quadrati e il centro ottico in mezzo alla foto, si ricavano la lunghezza focale e la posizione della fotocamera (`cameraFromBase` in `src/photo.ts`), quindi anche le altezze. Il riquadro giallo della figura deve coincidere con quella vera; «Prospettiva» regola a mano la lunghezza focale.
   - **Angoli trovati da soli**, per ogni figura: appena caricata la foto, i pezzi vengono separati dallo sfondo per colore (le ombre grigie no) e se ne prende il contorno (`findCorners` in `src/photo.ts`): una prima stima (di tre quarti: l'esagono del contorno, con l'angolo dietro nascosto da parallelogramma o dalla fotocamera adattata ai 6 vertici). Poi, per ogni verso della base, gli 8 numeri degli angoli si muovono (simplesso) finché la figura disegnata con la fotocamera che danno, cubetto per cubetto, copre al meglio la sagoma dei pezzi (`refineFit`, intersezione su unione); si tiene il verso migliore. Dall'alto lo stesso con le caselle della figura. Questo funziona solo con la figura **completa**.
   - **Figura costruita a metà** (di tre quarti): la sagoma non è più una scatola, e una scatola troppo grande la «spiega» quasi altrettanto bene. Allora si cerca direttamente la fotocamera intorno alla figura (`fitOrbit` in `src/photo.ts`: da che lato, quanto in alto, a che distanza, la rotazione del telefono, dove sta il centro, la lunghezza focale). Ogni fotocamera è giudicata da due cose insieme:
     - la sagoma: i cubetti che quasi tutti cadono sui pezzi (gli altri sono vuoti) devono coprirla, con i cubetti sul tavolo tutti presenti e nessuno sospeso nel vuoto (`keptFit`);
     - gli spigoli dei pezzi: corrono tutti lungo le tre direzioni della figura (due sul tavolo e la verticale), quindi verso i loro tre punti di fuga (`edgels`, `edgeFit`). Sono loro a fissare l'inclinazione e l'obiettivo.
     Si provano tutti i lati e 5 altezze, poi le 6 migliori si rifiniscono (simplesso). Se poi l'intera scatola copre la sagoma (figura completa), si rifinisce come sopra. Una figura uguale ruotata di un quarto di giro non si distingue da una foto sola: dalla seconda foto in poi si sceglie il verso in cui le foto si accordano meglio. Nelle prove con cubi costruiti a metà l'errore tipico sugli angoli è sceso da circa 150 a circa 30 pixel (su 1000).
   - **Foto da lontano**: quasi senza prospettiva, gli angoli segnati a mano non distinguono una base inclinata in un verso da una inclinata nell'altro (come il cubo di Necker) e l'alto può venire verso il basso. Le foto si fanno dall'alto, quindi in quel caso la fotocamera viene cercata di nuovo (`fitCamera`, simplesso) con la regola che l'alto della figura vada verso l'alto della foto.
   - **Dove sono i pezzi** (`pieceMask`): zone lisce di colore pieno (il legno, e la scatola in cui sta), non il tavolo intorno, chiaro o stampato (una tovaglia a motivi non è liscia: i suoi blocchi variano o non somigliano ai vicini). I bordi tra facce e pezzi vengono uniti, si tiene la zona più grande e più al centro, cresciuta nei vicini dello stesso colore (facce in ombra) e con i buchi riempiti. Nelle foto 3/4 dice quali cubetti cadono sulla figura.
   - **Pezzi colorati in una scatola d'altro colore** (legno arancione nella scatola rossa): due colori pieni diversi; il fondo della scatola è liscio, il legno ha le venature: è fondo il gruppo più liscio.
   - **Tutto rosso** (la scatola rossa del gioco): il fondo vuoto ha lo stesso colore dei pezzi, quindi decidono i bordi (`detectCells` in `src/photo.ts`). Tra due pezzi, o tra un pezzo e il fondo, c'è sempre un bordo (scanalatura, smusso, gradino); dentro il fondo vuoto no. Le caselle si uniscono in zone attraverso i lati senza bordo; una zona chiaramente più scura delle zone intorno (più in basso, in ombra) è il fondo. Senza quasi bordi è la scatola vuota. Le foto ritagliate (sfondo trasparente) stanno su bianco.
   - **La figura** (`analyse`): ogni cubetto della figura viene guardato in ogni foto in alcuni punti al suo interno, e i colori di ogni foto si dividono in pezzi / il resto. Un cubetto resta solo se in tutte le foto cade sul colore dei pezzi. Poi le facce: il sopra e i lati hanno sfumature diverse; dove la foto mostra un'altra faccia rispetto a quella da cui il primo cubetto lungo la linea di vista verrebbe visto, quel cubetto è vuoto (solo con 2 foto o più). Un cubetto è **sicuro** (verde) se una linea di vista sul colore dei pezzi non incontra altri cubetti; gli altri restano **nascosti** (gialli): dietro o sotto un pezzo, dello stesso colore, possono essere pieni o vuoti.
   - **Correggere**: niente foto per strato; un tocco su un pallino della foto cambia il suo cubetto (il più vicino alla fotocamera): vuoto → con un pezzo → nascosto → vuoto.
   - Nelle prove con la scena stessa fotografata da 3 angoli (cubo, piramide, prisma, tre cubi) nessun cubetto sicuro è risultato sbagliato e nessun cubetto vero è andato perso; una foto sola lascia quasi tutto nascosto.
4. **«Controlla»**: una sola ricerca su tutta la figura (`partialProblem` in `src/game.ts`, nel worker): una soluzione completa in cui ogni pezzo che tocca le caselle costruite sta tutto su caselle costruite o nascoste, e gli altri non toccano le caselle costruite. Con caselle nascoste il «Sì» vuol dire «sì, se quelle nascoste sono come nella soluzione»; il «No» resta un no. Le risposte: **Sì** (i pezzi vengono messi come nella foto; «Mostra la soluzione» mette anche gli altri), **No** (così non si completa), **Le caselle segnate non si coprono con i pezzi** (da correggere), **Non lo so** (ricerca troppo lunga). Il «Sì» vale per qualsiasi modo in cui i pezzi possono stare sulle caselle viste: nel gioco vero sono tutti dello stesso colore e la foto non dice quale pezzo è quale. «Altra disposizione» mostra gli altri modi, ognuno con il suo «si può completare».

Nessuna foto lascia il browser.

## Impostazioni ⚙

Il bottone ⚙ in alto a destra apre il pannello. Le scelte restano nel browser (`localStorage`, chiave `kuedro.settings`); un parametro con lo stesso nome nell'indirizzo vale per quella visita (per esempio `?shadows=0&hints=3&sens=1.5`). «Ripristina» torna ai valori di base.

«Leggi figure e soluzioni da» (`?sources=goals,goalsNT`) sceglie le tabelle del database: `goals` (figure del gioco, con le soluzioni in `solutions`) e `goalsNT` (figure create, con le soluzioni in `solutionsNT`). Almeno una resta accesa; una figura presente in tutte e due si vede una volta sola. Nel menu delle figure ogni carta porta il nome della tabella da cui viene (`file`: c'è solo nel file del gioco; `browser`: solo in questo browser).

| Voce | Parametro | Cosa fa |
|---|---|---|
| Ombre | `shadows` | Ombre dei pezzi e sul piano (sì di base) |
| Colore dei pezzi, Multicolore | `color` | Tinta di tutti i pezzi o colori di Unity |
| Colore della serigrafia | `logoColor` | Il colore del logo Kuedro sul pezzo quadrato, sulla scatola e nel vassoio, e della serigrafia sulle facce, per esempio `logoColor=ffffff`; «Oro» torna a quello di base |
| Serigrafia sulle facce | `facePrint` | Sì (di base): se c'è una serigrafia, ogni pezzo ne porta la sua parte quando è messo dove resta una soluzione (compare brillando), e il logo sul pezzo quadrato non si vede. Nel link la serigrafia è `print=front.top` (le facce: `front`, `back`, `left`, `right`, `top`, `bottom`) con il logo, `print=front~CIAO` con un testo; `front(10,-5,150)` sposta il disegno del 10% a destra e del 5% in basso e lo ingrandisce al 150%, un quarto numero lo gira (`front(0,0,100,45)`: 45° in senso orario). Ogni faccia può avere fino a 3 disegni, separati da `\|` (`front\|front(25,-25,45)~CIAO`); `front*id` è un'immagine caricata. In «Crea una figura» si fa trascinandoli sulla faccia, con la rotella, due dita o i cursori |
| Disegno sulle facce | `print` | Le facce e che cosa stampare (logo o testo) per tutte le figure che non hanno una serigrafia loro, scelta in «Crea una figura» o in admin |
| Sfondo | `bg` | Colore dello sfondo: selettore o campioni (beige, sabbia, crema, bianco, grigio verde, azzurro, scuro); `bg=ffffff`. «Predefinito»: beige `#ece0c8` |
| Luce: intensità | `light` | 20–200% (100 di base): tutte le luci insieme, sulla scatola e sulle carte del vassoio |
| Luce: colore | `lightColor` | Il colore della luce, per esempio `lightColor=ffd9a0` (calda); «Bianca» torna alla luce di base |
| Muovere i pezzi | `controls` | Bottoni, Gesti o SketchUp |
| Istruzioni dei gesti sul pezzo | `help` | Le righe di aiuto sui gesti nel pannello del pezzo selezionato |
| Zone sposta / ruota | `zones` | Mostra il centro (sposta) e l'anello (ruota) sotto il mouse |
| Frecce dei gesti | `arrows` | Frecce e archi dei movimenti possibili durante il trascinamento |
| Lontano dalla scatola torna nel vassoio | `outToTray` | 3 passi oltre la scatola o fuori vista: nel vassoio. Se no, il pezzo resta fuori (segnato «fuori») |
| Salta le rotazioni inutili | `skipTurns` | Girando un pezzo si passa oltre le posizioni uguali a quella di adesso e quelle che non entrano nella figura vuota (sì di base); ogni asse però ruota sempre: se attorno a lui sono tutte inutili, di 180°; i pezzi già messi non contano |
| Spostamento su un solo asse | `oneAxis` | Sì: un trascinamento sposta il pezzo lungo un solo asse, avanti e indietro; no (di base): il pezzo segue il puntatore anche in diagonale e nelle curve |
| Clic fuori dai pezzi: deseleziona | `clickOut` | Un clic o un tocco fuori dai pezzi vale come «Fatto» (sì di base); girare la vista no |
| Zone solo sul pezzo selezionato | `zonesOne` | Con un pezzo selezionato gli altri non mostrano le zone finché non lo si lascia (sì di base) |
| Cornice blu sul pezzo selezionato | `selFrame` | Il pezzo selezionato ha una cornice blu spessa (sì di base) |
| Cubi rossi dove due pezzi si sovrappongono | `showOverlap` | Le caselle condivise si vedono attraverso i pezzi; lo stato dice sopra quali pezzi si è (sì di base) |
| Lasciato sopra altri pezzi: va nel posto libero più vicino | `freeOnDrop` | Deselezionando un pezzo sovrapposto, si sposta senza girarsi nel posto libero più vicino, nella figura o fuori dalla scatola (sì di base) |
| Tastiera: configura i tasti | `keys` | Il tasto di ogni comando: si tocca quello di adesso e si preme il nuovo; se era di un altro comando, i due si scambiano. Esc (Fatto) e Ctrl+Z (Annulla) valgono sempre. Nell'indirizzo solo quelli cambiati: `keys=left=a,hint=Space`. C'è in ogni profilo, e non dove ci sono solo le dita |
| Sensibilità: gesti sui pezzi | `sens` | 0,5–2: più alto, meno strada col mouse per un passo o un quarto di giro |
| Sensibilità: rotazione della vista | `viewSpeed` | 0,5–2: velocità con cui si gira la scatola |
| Lingua del gioco (menu con la bandiera) | `lang` | `it`, `en`, `fr`, `de`, `es`, `zh`, `ko`; senza, quella scelta l'ultima volta o quella del browser |
| Aiuti: livello | `hints` | 0 Nessuno (sparisce «Aiuto»), 1 Pezzo (dice quale pezzo provare), 2 Posizione (la sagoma, di base), 3 Metti (il pezzo va a posto da solo), 4 Mista (nella versione semplice: la sagoma di dove va il pezzo selezionato; senza selezione, se c'è un pezzo fuori dal vassoio e fuori posto, la sagoma di dove va; altrimenti il primo tocco dice quale pezzo prendere, il secondo mostra dove va) |
| Soluzioni possibili | `solCount` | Mostra o nasconde il conteggio |
| Il gatto scombussola i pezzi, dopo quanti secondi | `cat`, `catAfter` | Se il giocatore non fa nessuna mossa per `catAfter` secondi (30–600, 120 di base) arriva un gatto 3D che sposta i pezzi messi, mai quelli fissi o quello in mano. «Annulla» li rimette a posto. `cat=0` lo spegne |
| Che cosa fa il gatto | `catMode` | `zampata` fino a 5 pezzi in un colpo; `uno` (di base) un pezzo alla volta: lo annusa, lo raspa, poi lo toglie (torna nel vassoio) o lo sposta; tra uno e l'altro si lava o riposa; `tutto` li butta fuori tutti e ci gioca finché non rientrano; `caso` ogni volta una a caso |
| Poi resta nei paraggi | `catStays` | Sì (di base): dopo si ferma vicino alla figura, si lava e riposa; se il giocatore non fa niente gioca con i pezzi fuori, uno alla volta: li allontana e poi li ripone nel vassoio. No: se ne va |
| Danni permanenti anche se lo scacci | `catPermanent` | No (di base): toccando il gatto scappa e la figura torna com'era (poi torna una volta, soffia alla freccia, o all'ultimo punto toccato, e riscappa; un clic vicino a lui lo fa soffiare, uno lontano è un agguato lì; girare la visuale non lo disturba). Sì: scappa, ma i pezzi restano dove li ha messi |
| Due stick: Abilita | `sticks` | Solo dove c'è uno schermo touch (altrove non compaiono, e in ⚙ la sezione c'è solo in `/admin`). No (di base). Sì: con un pezzo scelto compaiono due stick, uno lo sposta e l'altro lo ruota, nella direzione in cui li si spinge; più li si spinge, più va veloce (conta anche la sensibilità). Valgono con qualunque modo di muovere i pezzi |
| Stick che sposta | `stickMove` | `left` A sinistra (di base), `right` A destra |
| Grandezza | `stickSize` | `small`, `medium` (di base), `large` |
| Distanza tra i pezzi: iniziali / mobile / fissati | `gapStart`, `gapMove`, `gapFixed` | Il solco fra un pezzo e l'altro, 0–20% di una cella (3% di base), uno per ciascun tipo: i pezzi messi dalla sfida, il pezzo che si sta muovendo, i pezzi lasciati sul tavolo. 0: i pezzi riempiono le celle |
| Smussatura dei pezzi / fissati | `bevel`, `bevelFixed` | Quanto sono arrotondati gli spigoli, 0–40% di mezza cella (14% di base con l'aspetto legno): il primo per tutti i pezzi, il secondo per i pezzi lasciati sul tavolo. 0: spigoli vivi |
| Smussatura tonda | `bevelRound` | Sì: gli spigoli hanno il profilo di un quarto di cerchio, più tondo e senza la riga di luce sullo spigolo. No (di base): la smussatura classica |
| Bottoni dello zoom | `zoomBtns` | `auto` Intelligente (di base: spariscono appena la rotella o due dita hanno zoomato, e restano nascosti), `show` Mostra, `hide` Nascondi. ⌂ resta sempre |
| Pezzi messi (0 / 13) | `progress` | Mostra o nasconde l'etichetta dei pezzi messi («13 / 13 · 64/64»). Nascosta di base (`?progress=1` la mostra) |
| Caselle vuote della figura | `emptyCells` | `outline` Solo contorno, `ghost` Come ora (contorno, figura in trasparenza, griglia sul piano; di base), `cubes` Tutti i cubi (ogni cubo che manca, uno per uno) |
| Aiuti: massimo per partita | `hintMax` | 0 di base (senza limite), fino a 20. Un pallino su «Aiuto» dice quanti ne restano. Conta ogni posizione mostrata (dire il pezzo e poi mostrare dove va è un aiuto solo); rivedere la stessa, «è già in un posto giusto» e «non c'è soluzione» non contano. Annullare o ricaricare la pagina non li restituisce, una nuova partita sì |
| Aiuti: cerca sul dispositivo se mancano meno pezzi di | `hintLocal` | 5 di base, da 0 (mai) a 14 (sempre). Con più pezzi da mettere l'aiuto usa solo le soluzioni del database e quelle salvate con la figura |
| Calcolate sul dispositivo | `solLocal` | No (di base): le conta il database, fra le sue soluzioni con i pezzi messi. Sì: le calcola il browser, tutte |
| In «Soluzione da giocare»: ricerca delle soluzioni completata o no | `searchDone` | Dice se la ricerca di tutte le soluzioni della figura è finita (no di base; in `/admin` e in `/build` si vede sempre) |

### Pezzi ricordati nella sessione

I pezzi sul tavolo restano in memoria per ogni figura finché la scheda è aperta (`sessionStorage`, chiave `kuedro.session.<figura>`): ricaricando la pagina, o passando a un'altra figura e tornando, si ritrovano dove erano, anche in una sfida (la sua soluzione e i pezzi fissi). `?fresh` riparte dal tavolo vuoto.

Se il browser non supporta WebGL, il gioco, `viewer.html` e `pezzi.html` passano alla stessa pagina della versione senza WebGL, `/webTS`, con gli stessi parametri (`src/webgl-check.ts`; `?nowebgl=1` lo fa apposta).

### Versione senza WebGL (`/webTS`)

https://mitchpisa76.github.io/Kuedro/webTS/ è lo stesso gioco (stesso codice di `src/`, stessi comportamenti) disegnato con il canvas 2D: il renderer in TypeScript di `webts/` prende il posto di `WebGLRenderer` di three.js. Luci e ombre sono più semplici (facce a tinta unita, niente venatura del legno). `npm run build` crea anche `dist-webts/`; `E2E_TARGET=webts npm run test:e2e` lancia tutti i test lì con WebGL spento.

### Profili: versione admin e pannello ridotto

- **Semplice, avanzata, admin**: il gioco aperto senza parametri è quello **semplice** (il profilo `semplice` di `data/profiles.json`: in ⚙ solo colore dei pezzi e istruzioni dei gesti, più «Ripristina», `DEFAULT_PROFILE` in `src/profiles.ts`). `index.html?advanced=1` è la versione **avanzata**: il gioco completo, con tutte le impostazioni in ⚙. `?profile=nome` sceglie un altro profilo.
- **Admin**: https://mitchpisa76.github.io/Kuedro/admin/ (`/adminTS` senza WebGL; solo da `main`). Modifica il profilo della versione **semplice** (con `?profile=nome` un altro, come nel gioco); i vecchi link `/web/?admin=1` ci portano da soli, con gli altri parametri. In locale e in `web_test/` la pagina non c'è: lì vale ancora `?admin=1`: ogni cambio in ⚙ (impostazioni, colore, comandi, righe spuntate ☑ che i giocatori potranno ancora cambiare) si salva da solo nel profilo di questo browser, e il gioco senza parametri lo usa appena si ricarica. «Stai modificando» dice quale profilo è; «Carica» ne apre un altro, «Salva profilo» con un altro nome ne crea uno nuovo, «Elimina» lo toglie da questo browser (o dal database, con due tocchi, se è lì), «Ripristina» torna al profilo condiviso, «Copia link» dà il link del gioco con il profilo. L'avanzata tiene le sue impostazioni a parte.
- **Opzioni fisse di una figura**: in admin il 📌 accanto a una riga di ⚙ la rende fissa per la figura aperta: vale per tutti quando la si gioca, al posto di quella generale, e il giocatore non la cambia. Un altro tocco la toglie. Stanno sul server, nella colonna `opts` di `goalsNT`: una figura che non è in quella tabella va prima salvata in «Crea una figura».
- **Giocare con un profilo**: `index.html?profile=nome`. Le impostazioni del profilo sono la base e ⚙ mostra solo le righe spuntate (più «Ripristina», che torna al profilo). Le scelte del giocatore restano a parte (`kuedro.settings@nome`). Il profilo si cerca nell'indirizzo stesso (`profile=~…`, il link di «Copia link»: funziona ovunque), poi in questo browser, poi nel database, poi in `data/profiles.json`.
- **Profili per tutti**: «Pubblica per tutti» salva il profilo nel database, nella tabella `watermarksNT` (`GET`, `PUT` e `DELETE /profiles`, `watermarks-nt.js` in SQLServer; `src/profiles-db.ts` qui): vale subito, senza GitHub. Un profilo che c'è nella tabella vince su quello di `data/profiles.json`, che resta la riserva per quelli che non ci sono. Se il server non risponde entro 2,5 secondi il gioco usa l'ultima risposta avuta in quel browser, poi il file. Chi può salvare lo decide solo il server (`access.js`): oggi chiunque. Un profilo è `{ name, settings, color, controls, panel }`; `panel` sono le righe di ⚙ (`data-set` in `index.html`). Senza `panel`: colore, sfondo, comandi, istruzioni, aiuti.

## Visualizzatore delle soluzioni (`/viewer`)

La pagina è `viewer.html` nel sorgente e ha un indirizzo suo: https://mitchpisa76.github.io/Kuedro/viewer/ e, senza WebGL, https://mitchpisa76.github.io/Kuedro/viewerTS/ (script e stili sono quelli di `/web` e `/webTS`). Il vecchio `web/viewer.html` ci porta con gli stessi parametri (`src/old-address.ts`), quindi i link e gli iframe già in giro funzionano. Si pubblica da `main`; in `web_test/` resta `viewer.html`.

Una pagina a parte mostra in 3D una soluzione scelta per **forma** e **ID**: `viewer.html?goal=Cube4x4x4&id=123`.
L'ID è quello del gioco Unity (`SolutionId`): la posizione della soluzione tra quelle della forma nel database, 0 è la prima (`SELECT * FROM solutions WHERE goal='...' LIMIT id,1`, dopo un `COUNT(*)` per sapere fin dove si arriva).
Il server e la chiave sono quelli del gioco (`src/db.ts`, condiviso con `app.ts`); `?db=URL` usa un altro server, `?db=off` solo le soluzioni salvate con il gioco in `data/goals.json` (di solito solo l'ID 0).

- «Forma» ha due gruppi: le figure del gioco (tabella `goals`, soluzioni in `solutions`) e quelle create (`goalsNT`, soluzioni in `solutionsNT`; `&table=goalsNT` nell'indirizzo). Le create compaiono quando il server risponde. Le domande si possono fare anche mentre una ricerca scrive: se il server è occupato (`SQLITE_BUSY`) la pagina riprova (`dbQuery`), e il numero di soluzioni si richiede quando quello noto non basta.
- Trascinare gira la vista, rotella o due dita fanno lo zoom; anche le frecce e + / −.
- ◀ ▶ passano all'ID vicino, «A caso» ne prende uno a caso. L'indirizzo segue la scelta, quindi si può condividere.
- Per ogni pezzo, il quadratino ne sceglie il colore (vale più di «Colori»; «Azzera colori» toglie quelli scelti) e il nome lo nasconde o lo mostra (per vedere dentro il cubo); «Esplodi» allontana i pezzi dal centro; «Gira» fa girare la figura da sola; «Colori» passa dai colori di Unity al rosso del gioco vero (`?color=rosso`).
- Il pannello ha tre schede: «Pezzi e colori», «Aspetto» (sfondo, luce, ombre, fessure, smussatura), «Serigrafia». Un secondo tocco sulla scheda aperta la chiude.
- «Serigrafia» stampa il logo o un testo su una o più facce della figura, come nel gioco; se ne sceglie il colore («Oro» quello di base). Una figura di `goalsNT` con la sua (`opts`) la mostra da sola; «Della figura» la rimette.
- Il jolly è riconosciuto dalla sua forma (nome e colore della forma).

## I pezzi in 3D (`pezzi.html`)

I 12 pezzi e le 16 forme del jolly (`src/level-data.ts`), uno alla volta o tutti insieme: `pezzi.html?piece=X`, `?piece=jolly-L3D1`, `?piece=tutti`.
La vista si gira come nel visualizzatore delle soluzioni (la scena è in `src/view3d.ts`, comune alle due pagine, lo stile in `css/viewer.css`). In «Tutti» un tocco su un pezzo lo apre da solo; «Colori» passa al rosso del gioco vero.

## Il login (`/build`, `/db`, `/stats`, `/admin`)

Queste pagine chiedono di entrare con Google o Facebook; il gioco, il viewer e i link alle figure restano aperti a tutti. Si entra una volta e vale per tutte, per 30 giorni dall'ultimo giorno d'uso; «Esci» è accanto all'indirizzo di chi è entrato.
Chi può entrare e i codici di Google e Facebook si impostano sul server, in `data/auth.json` (README di SQLServer, «Il login»). Finché quel file non c'è le pagine restano aperte e dicono «login non attivo».
Le pagine sono file pubblici: a proteggere i dati è il server, che senza login non accetta modifiche. Le letture che servono al gioco (figure e soluzioni, con `/query`) restano aperte a tutti.

## Il database (`/db`)

La pagina è `db.html` nel sorgente e si apre a https://mitchpisa76.github.io/Kuedro/db/ (solo da `main`; script e stili sono quelli di `/web`). Si può solo guardare: manda soltanto `SELECT`.

- In alto lo stato della connessione (ricontrollato ogni 30 secondi), la versione del programma SQLServer con il suo ultimo commit, da quando è in funzione, la versione di SQLite e la grandezza del database. La versione del programma viene da `GET /version`: un server non ancora aggiornato non ce l'ha, e la pagina lo dice; il resto funziona lo stesso.
- Le tabelle con il numero di righe e, per quella aperta, le colonne (tipo, chiave, obbligatoria) e le righe a pagine, con «Vai alla riga». Un testo lungo si apre toccandolo.
- Sotto il nome di ogni colonna c'è un filtro (Invio per cercare): `testo` contenuto, `=testo`, `!=testo`, `>5`, `<=5`, `NULL`, `!NULL`; nelle colonne `hash_` i numeri sono le caselle occupate dal pezzo (`5 12` = tutte e due). Più filtri valgono insieme.
- Parametri: `?table=solutions&row=1001&size=50&filter.goal=Cube4x4x4&filter.hash_X=5 12`, più `db=` e `dbkey=` come nel gioco.

## I grafici della ricerca (`/stats`)

La pagina è `stats.html` nel sorgente e si apre a https://mitchpisa76.github.io/Kuedro/stats/ (solo da `main`); un browser senza WebGL va da solo a `/statsTS`, che disegna la figura con il canvas 2D. Se la figura non si può mostrare, al suo posto c'è scritto perché. Legge `goalsNT_stats` e `goalsNT_part` (con `goalsNT` e `solutionsNT` e, per il confronto, `goals` e `solutions`), anche mentre una ricerca è in corso, e non scrive niente.

- **Percorso**: i range nell'ordine in cui la ricerca li incontra, dalla prima all'ultima combinazione, in 50 tratti uguali. Si misura in combinazioni (quanto è grande ogni range, una stima che si conosce dall'inizio) o in prove fatte. Le soluzioni di un range più lungo di un tratto si dividono in parti uguali tra i tratti che occupa.
- **Figura**: accanto al primo grafico c'è la figura in 3D. Passando sul grafico (o con le frecce) mostra i pezzi fissi del range in quel punto, cioè quelli con cui comincia quel gruppo di combinazioni; in trasparenza c'è una soluzione di quel range, cercata al momento nel browser senza chiedere niente al server; dove non ce ne sono, il tentativo che arriva più avanti. Un clic la tiene ferma, ‹ e › scorrono le altre soluzioni, «Figura intera» torna indietro. Le ricerche fatte con una versione vecchia non si possono ricostruire.
- **Forma del jolly**: il disegno di ogni forma e quante soluzioni di `solutionsNT` usano ogni forma del jolly (colonna `jollyId`). Un clic su una forma mostra in 3D le sue soluzioni, con il jolly pieno e gli altri pezzi in trasparenza; ‹ e › le scorrono nell'ordine in cui sono state trovate. I doppioni sono contati; le soluzioni con una forma che il jolly non ha sono dette a parte.
- **Postazioni**: il nome in `worker` è scelto a caso ogni volta che si preme «Trova le soluzioni», quindi lo stesso computer può comparire più volte, e di un range passato di mano resta chi l'ha finito.
- **Soluzioni doppie**: due soluzioni che si ottengono scambiando il jolly con il pezzo di cui ha la forma. Le girate di una figura simmetrica sono contate a parte. La pagina lo spiega con un esempio (`src/doubles.ts`).
- **Database originale**: quante soluzioni hanno le figure di `goals` nella tabella `solutions`, accanto a quelle trovate dalla ricerca sulla stessa forma (i nomi nelle due tabelle sono diversi). Si dice quante ne mancano solo se la ricerca è finita. Il conto è lento sul server: i grafici non lo aspettano.
- «Azzera soluzioni», e una versione nuova della ricerca, ricominciano anche le statistiche.
- Parametri: `?goal=NOME` (in `goalsNT`), `&by=tries`, più `db=` e `dbkey=` come nel gioco.

## Creare una figura (`/build` e `/buildTS`)

La pagina è `build.html` nel sorgente e ha due indirizzi suoi, fuori da `/web`: https://mitchpisa76.github.io/Kuedro/build/ e, senza WebGL, https://mitchpisa76.github.io/Kuedro/buildTS/ (`/build` ci passa da sola). Lì c'è solo la pagina: script e stili sono quelli di `/web` e `/webTS` (`scripts/build.mjs`, `dist-build/`). Si pubblica solo da `main`. Si costruisce cubo per cubo su un piano di 16 × 16:

- Un tocco sul piano o sulla faccia di un cubo ne aggiunge uno; con «Togli» (o il tasto destro del mouse) lo toglie. Trascinare gira la vista, «Annulla» o Ctrl+Z torna indietro. «Seleziona…» sceglie la figura da cambiare: una del gioco (tabella `goals`) o una creata (`goalsNT`).
- «Salva» con lo stesso nome tiene la figura scelta, anche con altri cubi: cambia forma, e le soluzioni della forma di prima si tolgono (lo chiede). Con un altro nome ne crea una nuova e quella scelta resta com'è. Le figure del gioco non si sovrascrivono: con altri cubi se ne fa una copia. Due figure possono avere la stessa forma (cloni): la pagina avvisa, il codice della seconda finisce con `.2` e le soluzioni sono in comune. Le regole sono in `src/save-plan.ts`.
- Una figura ha 64 cubi. Arrivati a 64 la pagina cerca una soluzione con i 13 pezzi: **si può fare**, **impossibile** (non si salva), oppure **non trovata** in circa mezzo minuto (si può salvare lo stesso).
- «Salva» la tiene in questo browser (`localStorage`, `kuedro.figures`) e la manda al server (`/figures`, repository SQLServer), dove la vedono tutti: nel menu del gioco sono le figure «dei giocatori». Se il server non risponde resta nel browser, e ci riprova alla prossima apertura della pagina. Il gioco la mostra nel menu dopo le sue 6. Stesso nome o stessa forma: sostituisce quella di prima.
- «Livello» e «Autore»: quelli della figura sul server (tabella `goalsNT`), uguali per tutti; si cambiano dopo averla salvata. Nel menu del gioco le figure create sono in ordine di livello.
- «TAG»: un tocco dà un tag alla figura o glielo toglie, «Crea tag» ne fa uno nuovo, ✕ lo elimina da tutte le figure. I tag stanno sul server e valgono per tutti. Le figure del database originale partono con `Origin`, tutte le altre con `Custom`. In `/admin`, in ⚙ «Scelta della figura», si sceglie, per ogni profilo, le figure di quali tag mostrare nel menu (`tagsOff`: quelli spenti), quali escludere (`tagsOut`: una figura con uno di questi non c'è mai, anche se ha altri tag) e se mostrarlo in tab, una per tag (`tagTabs`).
- «Trova le soluzioni» salva la figura, ne cerca le soluzioni nel browser e le manda al server (tabella `solutionsNT`, fatta come `solutions`). La ricerca è divisa in range di combinazioni: ogni computer ne riceve alcuni dal server, li finisce e ne chiede altri; quando non ce ne sono più di liberi, i più lunghi si dividono. Lo stato di ogni range resta nel database (tabella `goalsNT_part`), quindi si può fermare e riprendere da qualsiasi computer (la figura si trova in «Seleziona…»). Ogni computer usa tutti i suoi processori meno uno (al massimo 8); con `?cores=N` nell'indirizzo se ne sceglie il numero. Finisce quando ha cercato tutto; poi il server ricontrolla tutte le soluzioni e riconta le statistiche: intanto la figura è «in riflessione», alla fine è «pronto» (o «da rifare», se ne mancano). Il server le tiene tutte (un milione occupa circa 550 MB). Ha bisogno del server. Il bottone è spento solo se i cubi non sono 64, se la figura è impossibile o se è già stato cercato tutto: il motivo è scritto accanto. Le figure del gioco si possono cercare come le altre.
- «Statistiche della ricerca»: prove fatte, soluzioni trovate e quante sono davvero diverse (tabella `goalsNT_stats`). I pezzi simmetrici non creano doppioni (ogni gruppo di caselle si prova una volta sola per pezzo); li crea il jolly con la forma di L, N, P, U, V, W o Z, perché si può scambiare con quel pezzo (in Rock n' Roll le 162 soluzioni sono 91 costruzioni), e una figura simmetrica, dove la stessa soluzione girata conta come un'altra. «Come funziona la ricerca» descrive l'algoritmo.
- «Azzera soluzioni» (da premere due volte) toglie dal server, per tutti, le soluzioni di quella figura e la sua ricerca, che si può rifare da capo; la figura resta.
- «Mostra la ricerca» mette al posto dei cubi i pezzi che la ricerca sta provando, con le prove in corso: «F 3/12» è la terza di 12 possibili in quel punto per il pezzo F. Sono immagini prese ogni tanto: la ricerca fa molte migliaia di prove al secondo.
- «Copia link» dà `index.html?goal=mia-CODICE&title=NOME`: il codice contiene tutta la figura, quindi si apre in qualsiasi browser. `/build/` con gli stessi parametri la apre per modificarla.
- Le figure create stanno in una tabella a parte, non tra quelle del database Unity: il conteggio delle soluzioni si fa sul dispositivo e la Sfida usa la soluzione trovata per prima.

## Opzioni nell'indirizzo e widget da incorporare (`viewer.html`, `pezzi.html`)

Ogni scelta delle due pagine sta nell'indirizzo, che la pagina tiene aggiornato (un link copiato mostra la stessa vista):

| parametro | pagina | valori |
|---|---|---|
| `goal`, `id` | viewer | la forma e l'ID della soluzione |
| `table` | viewer | `goalsNT`: `goal` è una figura creata (tabella `goalsNT`), con le soluzioni di `solutionsNT`; senza, una del gioco |
| `explode` | viewer | 0–100, quanto sono allontanati i pezzi |
| `hide` | viewer | pezzi nascosti, per esempio `X,T,J` |
| `print` | viewer | la serigrafia: le facce (`front`, `back`, `left`, `right`, `top`, `bottom`) separate da punti, con `~TESTO` per un testo al posto del logo (`front.top~CIAO`); `none` nessuna, neanche quella della figura |
| `logocolor` | viewer | il colore della serigrafia e del logo sul pezzo 2×2, `rrggbb`: oro di base |
| `piececolors` | viewer | il colore di singoli pezzi, per esempio `X-ff0000,J-2050c0`; gli altri seguono `color` |
| `piece` | pezzi | `X` … `O`, `jolly-L3D1` …, `tutti` |
| `color` | tutte e due | `multi` (i colori dei pezzi), `rosso` o un colore `rrggbb` |
| `yaw`, `pitch`, `zoom` | tutte e due | la vista: gradi attorno, gradi dall'alto, ingrandimento (1 = tutto in vista) |
| `spin` | tutte e due | `1` gira da sola |
| `zoommin`, `zoommax`, `zoomlock` | tutte e due | i limiti dello zoom (come `zoom`, da 0.25 a 2.85); `zoomlock=1` lo tiene fisso a `zoom` (anche da «Incorpora») |
| `inertia` | tutte e due | trascinando veloce e lasciando, la figura continua a girare e rallenta: `0` no, `1` di base, `2` dura il doppio |
| `bg` | tutte e due | colore di sfondo `rrggbb` (anche dal selettore «Sfondo»), `none` trasparente (anche dal pulsante «Trasparente») |
| `shadows` | tutte e due | `0` senza ombre (anche dal pulsante «Ombre») |
| `gap` | tutte e due | la fessura tra i pezzi, 0–100 (anche dallo slider «Fessure»): `50` come nel gioco, `0` i pezzi si toccano (restano smussati: la smussatura è a parte, `bevel`), `100` il doppio |
| `bevel` | tutte e due | la smussatura degli spigoli, 0–100 (anche dallo slider «Smussatura»): `50` come nel gioco, `0` spigoli vivi, `100` il doppio |
| `light` | tutte e due | l'intensità della luce, 20–200% (anche dallo slider «Luce»): `100` com'è di solito |
| `lightcolor` | tutte e due | il colore della luce, `rrggbb` (anche dal selettore accanto a «Luce»): bianca di base |
| `round` | tutte e due | `1`: smussatura tonda (anche dal bottone «Tonda»), come «Smussatura tonda» nel gioco |
| `ui` | tutte e due | `0`: solo la vista 3D, senza pannelli |
| `db`, `dbkey` | viewer | un altro server o un'altra chiave, `db=off` senza database |

Un colore dato nell'indirizzo vale per quella visita e non cambia la scelta salvata.
**Incorpora** dà il link, il codice `<iframe>` e lo script, con la vista di quel momento (anche la misura):

```html
<div data-kuedro="viewer" data-goal="Cube4x4x4" data-id="123" data-explode="30" data-width="640" data-height="480"></div>
<script src="https://mitchpisa76.github.io/Kuedro/web/js/embed.js" defer></script>
```

`src/embed.ts` mette al posto di ogni `data-kuedro` (`viewer` o `pezzi`) un iframe con la pagina; ogni altro `data-…` è un parametro della tabella (di base `ui=0`).

Il jolly ha un solo colore per tutte le sue forme (`JOLLY_COLOR` in `src/level-data.ts`), nel gioco e nelle due pagine.

## File

| File | Contenuto |
|---|---|
| `index.html`, `css/style.css` | Interfaccia: la stessa disposizione della UI per telefono fatta in Unity |
| `src/level-data.ts` | Il livello esportato dalla scena Unity: 12 pezzi più 16 forme del jolly |
| `src/game.ts` | Logica senza grafica: figura da comporre, 24 rotazioni, controlli di posizione, aiuti dalla soluzione salvata e risolutore, lettura delle righe del database |
| `data/goals.json` | Le 6 figure del database Unity, con il numero di soluzioni e una soluzione salvata ciascuna, più quelle proprie del gioco («Rock n' Roll»), con tutte le soluzioni (`layouts`, una lettera per cella) |
| `figures/`, `scripts/add-goal.mjs` | Il disegno delle figure proprie del gioco; `node scripts/add-goal.mjs RockHorns` le controlla, ne cerca tutte le soluzioni e le scrive in `data/goals.json` (da rifare dopo `import-goals.mjs`) |
| `src/photo.ts` | Foto di una partita vera: omografia dai 4 angoli, campionatura delle caselle, divisione dei colori |
| `src/app.ts`, `src/app/` | Il gioco nel browser, un modulo per parte (elenco in `docs/moduli.md`): scena three.js, carte, gesti, sfida, foto, impostazioni |
| `src/material.ts` | Aspetto del gioco in legno: geometria dei pezzi con la fessura tra un pezzo e l'altro, venatura di faggio generata (diffusa e normal map), materiale con spigoli arrotondati |
| `package.json`, `scripts/` | Comandi del progetto: compilazione (`compile.mjs`), server locale (`serve.mjs`), build (`build.mjs`) e importazione delle figure (`import-goals.mjs`) |
| `tsconfig.json` | Opzioni di TypeScript (strict): `src/` → `js/` |
| `tests/` | `game.test.mjs` (logica) e `material.test.mjs` (geometria e colori), con `node --test`, e `e2e.mjs` (prova nel browser con Playwright, una parte per file in `e2e/`); `modules.mjs` dice quali test vanno con ogni parte |
| `vendor/three.module.min.js` | three.js 0.187 (licenza MIT, vedi `three.LICENSE.txt`) |
| `textures/` | Logo Kuedro (icona e incisione dorata sul pezzo quadrato); legno `rosewood_veneer1` (diffusa e normal map, 1024 px) per l'aspetto `unity` |

## Aspetto: il gioco in legno

Di base i pezzi imitano la scatola vera: faggio tinto e verniciato satinato, spigoli arrotondati, una fessura sottile tra un pezzo e l'altro, luce morbida dall'alto con ombra sul tavolo chiaro. Il pezzo quadrato (O) porta il logo Kuedro inciso in oro sulle due facce grandi.

- **Colore**: nelle Impostazioni ⚙, «Colore dei pezzi» sceglie la tinta di tutti i pezzi (rosso Kuedro `#e01c29` di base); «Multicolore» dà a ogni pezzo il suo colore di Unity. La scelta resta nel browser.
- `?color=1e5aa8` (esadecimale, anche a 3 cifre) impone il colore dall'indirizzo; `?color=multi` i colori di Unity.
- `?look=unity` torna all'aspetto del progetto Unity (pezzi colorati e luminosi, legno `rosewood_veneer1`).
- I valori dell'aspetto (luci, ruvidità, fessura, smusso, ombre) sono in `LOOKS` in `src/app/looks.ts`.

## Corrispondenza con Unity

| Unity | Qui |
|---|---|
| Spazio colore *Gamma*, nessun tone mapping | `ColorManagement` disattivato, uscita lineare, `NoToneMapping` |
| Shader `Custom/Tetramino` (copia dello Standard) | `MeshStandardMaterial` |
| `_Color` per pezzo, texture `rosewood_veneer1_diff` | `color` + `map` |
| `_BumpMap` rosewood `nor_gl`, `_BumpScale` 1.3 | `normalMap`, `normalScale` 1.3 |
| Smoothness = alfa dell'albedo × `_GlossMapScale` 0.589, Metallic 0 | `roughness` 0.411, `metalness` 0 |
| `_EmissionColor` = colore del pezzo | `emissive` = colore, intensità regolabile (`LOOK.emission`) |
| Luce ambiente: gradiente cielo (0.212, 0.227, 0.259), terreno (0.047, 0.043, 0.035) | `HemisphereLight` con gli stessi colori |
| *Spot Light* figlia della camera, intensità 1, angolo 96°, ombre morbide | `SpotLight` figlia della camera, ombre |
| `UpdateSpotLight`: luce puntiforme sul pezzo selezionato | `PointLight` che segue il pezzo selezionato |
| Sfondo `Color.beige`, FOV 60, cubetto `BaseCube` × 3 | Stessi valori |
| Coordinate a mano sinistra | Asse z invertito: i pezzi si vedono identici |

Differenze volute, tutte nell'oggetto `LOOK` in `src/app/looks.ts`:
- **Emissione:** in Unity è al 100% e rende i pezzi quasi piatti. Qui è al 55%, così si vedono il legno e la luce. Mettila a `1` per l'aspetto originale.
- **Spot:** in Unity ha portata 10 e quasi non raggiunge il cubo. Qui non ha limite di portata.
- **Ambiente:** il cielo di Unity schiarisce più del semplice gradiente, quindi l'ambiente ha un fattore 2.2.

## Figure da comporre e aiuti (database)

Il gioco non chiede più solo il cubo: si sceglie la figura da comporre toccando il nome in alto a sinistra.
Le figure vengono dal database del gioco Unity, tabelle `goals`, `counts` e `solutions`:

| Figura | Unity | Celle | Soluzioni |
|---|---|---|---|
| Quadrato 8×8 | `Square8x8` | 8×8×1 | 368.066 |
| Triangolo | `Triangle` | 15×8×1 | 4160 |
| Cubo 4×4×4 | `Cube4x4x4` | 4×4×4 | 676.602 |
| Piramide | `Pyramid2` | 5×5×4 | 1267 |
| Prisma 6×6×2 | `Prism3D6x6x2` | 6×6×2 | 696 |
| Tre cubi | `ThreeCubes` | 5×5×4 | 1857 |

- **`data/goals.json`** contiene, per ogni figura: le 64 celle (con il loro numero nel database), il numero di soluzioni e una soluzione salvata (o più, in `stored`).
  Lo crea `node scripts/import-goals.mjs GoalsA.json GoalsB.json` dalla cache del database che il gioco Unity pubblica in `Data/` (repository MItchPisa76/Kuedro).
- **Un pezzo alla volta**: con un pezzo selezionato, un altro già sul tavolo si prende solo dopo averlo lasciato con «Fatto» (o Esc); toccarlo dice di farlo. Un pezzo del vassoio si può sempre prendere.
- **Aiuto** non sposta niente: mostra con una sagoma trasparente una posizione consigliata, e il pezzo lo mette il giocatore. Vale sempre per il pezzo selezionato, che non conta mai tra quelli messi, anche se è già nella figura (se è già in un posto giusto lo dice, e il tocco dopo ne mostra un altro); se nessuno è selezionato, per il prossimo pezzo della soluzione salvata (la sua carta nel vassoio lampeggia). Con il livello «Mista» (versione semplice) e nessun pezzo selezionato vengono prima i pezzi fuori dal vassoio e fuori posto; se non ce ne sono, il primo tocco dice quale pezzo prendere e il successivo mostra dove va. Messo dove diceva l'aiuto, il pezzo viene lasciato e il prossimo «Aiuto» passa al pezzo dopo. Ogni nuovo tocco mostra un'altra posizione dello stesso pezzo, se c'è; finite le posizioni ricomincia dalla prima. Sono consigliate solo le posizioni da cui si arriva ancora a una soluzione con i pezzi messi giusti (la ricerca gira nel worker); la prima è quella della soluzione salvata, quando gli altri pezzi messi la seguono, poi vengono quelle delle soluzioni del database con gli altri pezzi dove sono ora (`src/hint-places.ts`: `SELECT DISTINCT hash_U FROM solutions WHERE goal='…' AND hash_T='…' …`, senza il pezzo dell'aiuto), poi le altre, cercate sul dispositivo solo se mancano meno di 5 pezzi (`hintLocal`, il pezzo dell'aiuto conta tra i mancanti). Se il database non risponde si fa senza; con più pezzi da mettere lo dice. Per il jolly la sagoma può avere un'altra forma: il jolly la prende.
- **Soluzioni nel database** (sotto il nome della figura, di base): quante soluzioni del database hanno i pezzi messi giusti proprio dove sono. È la stessa domanda del gioco Unity (`RequestTargetSolutionPreviewGhost`): `SELECT COUNT(*) AS n FROM solutions WHERE goal='…' AND hash_T='…' AND …`, una condizione per pezzo. L'hash di un pezzo è quello di `Mino.getHash`: i numeri delle sue celle (`ids`), 2 cifre ciascuno dal più basso, con «00» in fondo per la O di 4 cubi; il jolly è la colonna `hash_J` (`placedHashes` e `countSql` in `game.ts`, verificati sulle righe di `GoalsB.json`). Ogni risposta resta in memoria; se il server non risponde il chip lo dice e riprova dopo 30 secondi.
- **Soluzioni possibili** (con «Calcolate sul dispositivo» nelle impostazioni) conta, mentre si gioca, le soluzioni ancora possibili con i pezzi messi giusti, con il jolly in qualsiasi forma. Il conto gira in un worker (`src/count-worker.ts`) e si ferma dopo 2,5 milioni di passi: allora dice «più di N». Con il tavolo vuoto o con uno o due pezzi si ferma quasi sempre lì; da tre o quattro pezzi in poi il numero è esatto e arriva subito. «Nessuna soluzione» vuol dire che un pezzo va tolto.
- **Pezzo senza via d'uscita**: quando un pezzo viene lasciato sul tavolo («Fatto», un altro pezzo preso dal vassoio) si cerca una soluzione con tutti i pezzi messi così. Se di sicuro non ce n'è nessuna, il pezzo brilla (bordo giallo che pulsa) e un messaggio lo dice, finché il tavolo non cambia.
- **Posti vuoti nascosti**: se un posto vuoto della figura è chiuso da pezzi in tutte e 6 le direzioni (non si vede da nessuna parte), un avviso rosso lo dice e il posto si vede in azzurro attraverso i pezzi (`hiddenEmpty` in `game.ts`).
- **Il numero nel pannello delle figure** è quello della tabella `counts`: le soluzioni salvate nel database Unity. Non sono tutte: per il prisma 6×6×2 il database ne ha 696, il conto completo ne trova 9784 (sommando le 16 forme del jolly).
- **Risolto!** ripete il numero di soluzioni nel database. E si fa festa (`src/celebrate.ts`): fuochi d'artificio e coriandoli per 6 secondi, una frase a sorpresa e, a caso, una sorpresa dei pezzi: tutti i colori dell'arcobaleno, un salto a onda o un giro della vista attorno alla figura. Con «riduci movimento» del sistema solo un po' di coriandoli.
- **Soluzione da giocare** (si apre da sola dopo aver scelto una figura, o con «🧩 Sfida» nel pannello delle figure): l'anteprima 3D della soluzione che sarà giocata, da girare trascinando. I pezzi già messi hanno il loro colore, quelli da trovare sono in trasparenza.
  - **Soluzione n.** (◀ ▶, il numero si può scrivere, 🎲 a caso): l'indice della soluzione nella tabella `solutions` (`LIMIT n-1,1`), «di N nel database» è il `COUNT(*)` di adesso. Se il server non risponde si usano le soluzioni salvate in `data/goals.json` e il dialog lo dice.
  - **Pezzi già messi** (− / +, da 0 a 13): quanti pezzi della soluzione sono sul tavolo all'inizio; gli altri restano nel vassoio. Quali sono è scelto a caso, «🔀 Altri pezzi» ne sceglie altri; il jolly è sempre l'ultimo, sul tavolo solo con 13. Con 0 il tavolo è vuoto e l'aiuto segue quella soluzione; con 13 la figura è già completa.
  - **Jolly usato**: la forma del jolly in quella soluzione, con nome e miniatura; nell'anteprima il jolly è sempre giallo.
  - «▶ Gioca questa soluzione» la mette sul tavolo: i pezzi già messi scendono al loro posto uno dopo l'altro e restano **fissi** (🔒 sulla carta: non si prendono, non si spostano, non si ruotano; toccarli gira la vista) fino a «Da vuoto» a figura finita (o a un'altra figura); ✕ chiude e lascia il gioco libero; «← Figure e foto» torna al pannello delle figure (per esempio per importare le foto). `import-goals.mjs` accetta altri file di righe di `solutions` (stesse colonne): quelle soluzioni restano disponibili anche senza server.
  - **Jolly: solo la forma della soluzione** (attiva di norma): il jolly può prendere solo la forma che ha in quella soluzione. Le altre forme sono grigie nel pannello del jolly, e anche aiuti e conto delle soluzioni le escludono (`allowed` e `formIndices()` in `game.ts`). Si può spegnere anche a sfida iniziata.
  - **Cronometro** in alto (`#timer`): parte con «▶ Gioca questa soluzione» e si ferma a figura finita. Con un menu aperto (figure, soluzione, foto, ⚙, About) o la pagina non in vista resta fermo («⏸») e poi riprende da lì; ricaricando la pagina si ritrova, rigiocando la stessa soluzione riparte da 0.
  - **Aiuto** segue la soluzione della sfida. A figura finita, «Con gli stessi N pezzi» e «Con N pezzi in meno» rigiocano la stessa soluzione; «Da vuoto» la chiude e torna al gioco libero (il jolly riprende tutte le forme).
  - `data/goals.json` ha anche gli `ids` delle celle, i numeri con cui il database scrive le soluzioni (`solutionFromRow`).
- Senza `?goal=` nell'indirizzo la pagina si apre sul pannello delle figure, per sceglierne una (dietro c'è l'ultima giocata). `?goal=Square8x8` apre subito una figura.
- In Unity la figura ha il piano 0 in basso; qui è capovolta (piano 0 in alto) così la piramide poggia sulla base. È una rotazione, non uno specchio, quindi le soluzioni restano valide (i test lo controllano per tutte e 6).

## Dati dal server

`index.html?goals=URL` carica le figure da un indirizzo: nel formato di `data/goals.json`, oppure come righe della query Unity
`SELECT * FROM goals INNER JOIN counts ON goals.name = counts.goal` (con `?solutions=URL` per le soluzioni salvate, colonne `hash_X` … `hash_J`).

`index.html?level=URL` carica i pezzi in JSON da un indirizzo:
- nello stesso formato di `level-data.ts` (`dims`, `pieces`, `jollyForms`);
- oppure come le righe della tabella dei blocchi del database Unity (`[name, index, pretty, v, u, h, map, info]`), con `levelFromUnityBlocks` in `game.ts`.

**Il server del database Unity** è `https://kuedro.myqnapcloud.com:3004` (`SQLite_Server_Address` in `Assets/Mtc/KuedroSQLiteDatabase.cs`):
- **letture**: `POST /query?` con corpo JSON `{"query": "<SQL in base64>"}`; la risposta è la lista delle righe in JSON, codificata in base64 (fra virgolette);
- **scritture**: `POST /execute?` con `{"execute": "<SQL in base64>"}`. La versione web non la usa; con il login attivo sul server serve essere entrati.

La pagina lo usa per il **conto delle soluzioni** (vedi sopra) e per la **soluzione da giocare**: prima `SELECT COUNT(*) AS n FROM solutions WHERE goal='…'` (quante soluzioni ha ora il database, che può non coincidere con quelle salvate col gioco), poi `SELECT * FROM solutions WHERE goal='…' LIMIT n,1` con `n` il numero scelto meno 1 (a caso all'inizio). Manda la chiave che il server chiede (`key`, in base64 come il gioco Unity): è nel JS della pagina, quindi pubblica, e vale anche per `/execute` finché sul server non c'è il login. `?dbkey=` ne usa un'altra. `?db=URL` sceglie un altro server, `?db=off` nessuno.
