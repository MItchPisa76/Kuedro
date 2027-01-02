export default {
    title: "Privacy e cookie",
    back: "Indietro",
    language: "Lingua",
    updated: "Aggiornata il {date}",
    short: { title: "In breve", lines: [
            "Kuedro non usa cookie propri, statistiche o profilazione. Per questo non trovi un banner da accettare.",
            "Nel tuo browser restano solo i dati tecnici che servono al gioco, e puoi cancellarli qui sotto.",
            "Per giocare non serve un account. Le foto che importi restano sul tuo dispositivo: non vengono inviate.",
            "Kuedro può mostrare annunci di chi lo fa, scelti a caso e senza usare dati su di te. Su altre piattaforme gli annunci possono essere della piattaforma, con la sua informativa.",
        ] },
    controller: { title: "Chi risponde dei dati", lines: ["Il titolare del trattamento è {controller}. Per ogni domanda o richiesta: [{contact}](controller)."] },
    browser: {
        title: "Che cosa resta nel tuo browser",
        lines: [
            "Il gioco usa la memoria del browser (localStorage e sessionStorage), che funziona in modo simile ai cookie. Sono tutti strumenti tecnici, necessari a quello che chiedi al gioco: la legge non richiede il consenso (art. 122 del Codice privacy italiano, art. 5.3 della direttiva 2002/58/CE).",
        ],
        head: { what: "Che cosa", why: "A che serve", until: "Fino a quando" },
        rows: {
            choices: { what: "Le tue scelte", why: "Lingua, colori, comandi, impostazioni, ultima figura, codici usati", until: "Finché non le cancelli" },
            game: { what: "La partita in corso", why: "Ritrovare i pezzi dove erano se ricarichi la pagina", until: "Finché non chiudi la scheda" },
            figures: { what: "Le figure che crei", why: "Ritrovare figure, bozze e immagini caricate", until: "Finché non le cancelli" },
            copies: { what: "Copie di risposte del server", why: "Mostrare numeri, tag e profili anche se il server non risponde", until: "Finché non le cancelli" },
            reserved: { what: "Accesso e profili di gestione", why: "Solo nelle pagine riservate: ricordare chi è entrato e i profili che modifica", until: "L'accesso scade dopo 30 giorni senza uso o con «Esci», i profili finché non li cancelli" },
        },
    },
    clear: {
        ask: "Cancella i dati salvati",
        warn: "Perderai impostazioni, partita in corso e le figure salvate solo in questo browser. Continuo?",
        yes: "Sì, cancella tutto", no: "Annulla", done: "Fatto: Kuedro non ha più dati in questo browser.",
    },
    stats: {
        short: "Kuedro non fa profilazione. Solo se accetti, Google Analytics conta come vanno le partite, con i suoi cookie, e il server del gioco conta i tempi di ogni figura.",
        title: "Le statistiche, solo se accetti", lines: [
            "Se accetti, Google Analytics riceve come vanno le partite: figura, pezzi già messi, tempo di gioco, pezzi messi, aiuti, partita finita, lasciata o continuata. Riceve anche dati del browser e del dispositivo e una posizione approssimativa. Non inviamo nomi, foto o figure create da te.",
            "Se accetti, anche il server del gioco riceve i tempi: per ogni partita finita senza aiuti la figura, i pezzi che mancavano all'inizio e i secondi. Servono a calcolare la difficoltà delle figure. Conserva solo conteggi, senza indirizzo IP né altro su di te: per questo dopo non si possono più ricollegare a te.",
            "Usa i cookie _ga e _ga_…, che durano al massimo 6 mesi. I dati delle partite restano in Google Analytics al massimo 14 mesi. Prima del tuo sì non si carica nulla di Google.",
            "La base giuridica è il tuo consenso (art. 6.1.a del GDPR). Li tratta per noi Google Ireland Limited, che può trasferirli negli Stati Uniti con le garanzie previste dal GDPR: [informativa di Google](google).",
            "Puoi cambiare idea qui quando vuoi. Se rifiuti, i cookie vengono cancellati e il gioco funziona allo stesso modo. Te lo chiediamo di nuovo dopo 6 mesi.",
        ],
        yes: "Adesso: hai accettato.", no: "Adesso: niente statistiche.", accept: "Accetto", refuse: "Rifiuto",
    },
    parts: [
        { title: "Che cosa arriva ai server", lines: [
                "Le pagine sono ospitate da GitHub Pages. GitHub registra l'indirizzo IP di chi le visita, per motivi di sicurezza, e può trattarlo negli Stati Uniti con le garanzie previste dal GDPR: [informativa di GitHub](github).",
                "Figure e soluzioni arrivano dal server del gioco. Per rispondere riceve il tuo indirizzo IP e la domanda del gioco, per esempio la posizione dei pezzi. Il programma non registra chi l'ha fatta.",
            ] },
        { title: "Le pagine riservate", lines: [
                "Le pagine di gestione chiedono di entrare con Google o Facebook. I loro servizi si caricano solo quando li scegli, e da quel momento possono usare cookie propri: [informativa di Google](google), [informativa di Meta](meta).",
                "Da loro il server riceve nome e indirizzo email, solo per controllare se puoi entrare. Se puoi, un codice con questi dati resta nel tuo browser. L'elenco degli indirizzi ammessi è sul server, finché l'accesso è autorizzato.",
                "Le figure salvate sul server, con le loro immagini e il nome scritto come autore, sono visibili a tutti e restano finché non vengono tolte.",
            ] },
        { title: "Perché possiamo usare questi dati", lines: [
                "La base giuridica è il legittimo interesse a far funzionare il gioco e a proteggere il sito e le pagine riservate (art. 6.1.f del GDPR). Non vendiamo dati e non prendiamo decisioni automatizzate su di te.",
                "Dare questi dati non è un obbligo, ma senza l'indirizzo IP le pagine non possono arrivare al tuo browser.",
            ] },
        { title: "I tuoi diritti", lines: [
                "Puoi chiedere di vedere, correggere, cancellare o ricevere i tuoi dati, di limitarne l'uso e opporti al loro uso (articoli 15-22 del GDPR). Scrivi al contatto indicato sopra.",
                "Puoi anche fare reclamo al [Garante per la protezione dei dati personali](garante) o all'[autorità del tuo paese](authorities).",
            ] },
        { title: "Altri siti", lines: ["Le viste 3D di Kuedro possono comparire dentro altri siti: per tutto il resto di quelle pagine vale la loro informativa."] },
    ],
};
