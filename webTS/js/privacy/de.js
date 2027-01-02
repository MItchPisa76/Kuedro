export default {
    title: "Datenschutz und Cookies",
    back: "Zurück",
    language: "Sprache",
    updated: "Aktualisiert am {date}",
    short: { title: "Kurz gesagt", lines: [
            "Kuedro verwendet keine eigenen Cookies, keine Statistik und kein Profiling. Deshalb gibt es kein Banner zum Akzeptieren.",
            "In deinem Browser bleiben nur technische Daten, die das Spiel braucht. Du kannst sie hier unten löschen.",
            "Zum Spielen brauchst du kein Konto. Importierte Fotos bleiben auf deinem Gerät: Sie werden nicht gesendet.",
            "Kuedro kann Anzeigen seiner Macher zeigen, zufällig ausgewählt und ohne Daten über dich zu verwenden. Auf anderen Plattformen können die Anzeigen von der Plattform stammen; dann gilt deren Datenschutzerklärung.",
        ] },
    controller: { title: "Wer für die Daten verantwortlich ist", lines: ["Verantwortlicher ist {controller}. Für Fragen und Anträge: [{contact}](controller)."] },
    browser: {
        title: "Was in deinem Browser bleibt",
        lines: [
            "Das Spiel nutzt den Speicher des Browsers (localStorage und sessionStorage), der ähnlich wie Cookies funktioniert. Alles davon ist technisch und für das nötig, was du vom Spiel verlangst: Das Gesetz verlangt dafür keine Einwilligung (Art. 122 des italienischen Datenschutzgesetzes, Art. 5 Abs. 3 der Richtlinie 2002/58/EG).",
        ],
        head: { what: "Was", why: "Wozu", until: "Bis wann" },
        rows: {
            choices: { what: "Deine Auswahl", why: "Sprache, Farben, Steuerung, Einstellungen, letzte Figur, verwendete Codes", until: "Bis du sie löschst" },
            game: { what: "Das laufende Spiel", why: "Die Teile nach dem Neuladen der Seite dort wiederfinden, wo sie waren", until: "Bis du den Tab schließt" },
            figures: { what: "Deine eigenen Figuren", why: "Figuren, Entwürfe und hochgeladene Bilder wiederfinden", until: "Bis du sie löschst" },
            copies: { what: "Kopien von Serverantworten", why: "Zahlen, Tags und Profile auch zeigen, wenn der Server nicht antwortet", until: "Bis du sie löschst" },
            reserved: { what: "Anmeldung und Verwaltungsprofile", why: "Nur auf den geschützten Seiten: merken, wer angemeldet ist und welche Profile bearbeitet werden", until: "Die Anmeldung endet nach 30 Tagen ohne Nutzung oder beim Abmelden, die Profile, wenn du sie löschst" },
        },
    },
    clear: {
        ask: "Gespeicherte Daten löschen",
        warn: "Du verlierst die Einstellungen, das laufende Spiel und die nur in diesem Browser gespeicherten Figuren. Fortfahren?",
        yes: "Ja, alles löschen", no: "Abbrechen", done: "Fertig: Kuedro hat keine Daten mehr in diesem Browser.",
    },
    stats: {
        short: "Kuedro macht kein Profiling. Nur wenn du zustimmst, zählt Google Analytics mit seinen Cookies, wie die Spiele laufen, und der Server des Spiels zählt die Zeiten jeder Figur.",
        title: "Statistik, nur mit deiner Zustimmung", lines: [
            "Wenn du zustimmst, erhält Google Analytics, wie die Spiele laufen: Figur, schon gelegte Teile, Spielzeit, platzierte Teile, Hilfen, Spiel beendet, verlassen oder fortgesetzt. Es erhält auch Daten über Browser und Gerät und einen ungefähren Standort. Wir senden keine Namen, Fotos oder von dir erstellten Figuren.",
            "Wenn du zustimmst, erhält auch der Server des Spiels die Zeiten: für jedes ohne Hilfe beendete Spiel die Figur, die am Anfang fehlenden Teile und die Sekunden. Damit wird berechnet, wie schwer die Figuren sind. Er speichert nur Zählungen, ohne IP-Adresse oder anderes über dich: Danach lassen sie sich dir nicht mehr zuordnen.",
            "Es verwendet die Cookies _ga und _ga_…, die höchstens 6 Monate gelten. Die Spieldaten bleiben höchstens 14 Monate in Google Analytics. Vor deinem Ja wird nichts von Google geladen.",
            "Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Google Ireland Limited verarbeitet die Daten für uns und kann sie mit den von der DSGVO vorgesehenen Garantien in die USA übermitteln: [Datenschutzerklärung von Google](google).",
            "Du kannst deine Meinung hier jederzeit ändern. Wenn du ablehnst, werden die Cookies gelöscht und das Spiel funktioniert genauso. Nach 6 Monaten fragen wir dich erneut.",
        ],
        yes: "Jetzt: Du hast zugestimmt.", no: "Jetzt: keine Statistik.", accept: "Akzeptieren", refuse: "Ablehnen",
    },
    parts: [
        { title: "Was bei den Servern ankommt", lines: [
                "Die Seiten liegen bei GitHub Pages. GitHub speichert aus Sicherheitsgründen die IP-Adresse der Besucher und kann sie mit den von der DSGVO vorgesehenen Garantien in den USA verarbeiten: [Datenschutzerklärung von GitHub](github).",
                "Figuren und Lösungen kommen vom Server des Spiels. Um zu antworten, erhält er deine IP-Adresse und die Anfrage des Spiels, zum Beispiel die Lage der Teile. Das Programm speichert nicht, von wem sie kam.",
            ] },
        { title: "Die geschützten Seiten", lines: [
                "Die Verwaltungsseiten verlangen eine Anmeldung mit Google oder Facebook. Deren Dienste werden erst geladen, wenn du sie auswählst, und können ab dann eigene Cookies verwenden: [Datenschutzerklärung von Google](google), [Datenschutzrichtlinie von Meta](meta).",
                "Der Server erhält von ihnen deinen Namen und deine E-Mail-Adresse, nur um zu prüfen, ob du Zugang hast. Wenn ja, bleibt ein Code mit diesen Daten in deinem Browser. Die Liste der zugelassenen Adressen liegt auf dem Server, solange der Zugang erlaubt ist.",
                "Auf dem Server gespeicherte Figuren sind mit ihren Bildern und dem als Autor angegebenen Namen für alle sichtbar und bleiben, bis sie entfernt werden.",
            ] },
        { title: "Warum wir diese Daten nutzen dürfen", lines: [
                "Rechtsgrundlage ist das berechtigte Interesse, das Spiel zu betreiben und die Website und die geschützten Seiten zu sichern (Art. 6 Abs. 1 lit. f DSGVO). Wir verkaufen keine Daten und treffen keine automatisierten Entscheidungen über dich.",
                "Du bist nicht verpflichtet, diese Daten anzugeben, aber ohne IP-Adresse können die Seiten deinen Browser nicht erreichen.",
            ] },
        { title: "Deine Rechte", lines: [
                "Du kannst verlangen, deine Daten einzusehen, zu berichtigen, zu löschen oder zu erhalten und ihre Nutzung einzuschränken, und der Nutzung widersprechen (Art. 15-22 DSGVO). Schreib an den oben genannten Kontakt.",
                "Du kannst dich auch bei der [italienischen Datenschutzbehörde](garante) oder bei der [Behörde deines Landes](authorities) beschweren.",
            ] },
        { title: "Andere Websites", lines: ["Die 3D-Ansichten von Kuedro können in anderen Websites erscheinen: Für alles andere auf diesen Seiten gilt deren eigene Datenschutzerklärung."] },
    ],
};
