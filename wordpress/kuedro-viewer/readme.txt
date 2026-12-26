=== Kuedro 3D ===
Contributors: mitch
Tags: 3d, puzzle, embed, block, shortcode
Requires at least: 6.3
Requires PHP: 7.4
Stable tag: 1.0.0

Mette nelle pagine di WordPress le viste 3D del viewer Kuedro.

== Description ==

Nel viewer (https://mitchpisa76.github.io/Kuedro/viewer/) prepara la vista, premi «Incorpora» e copia lo script, l'iframe o il link. Poi, in WordPress, scegli uno di questi modi:

* **Viste salvate**: menu «Kuedro 3D», «Aggiungi vista», dai un nome e incolla il codice. Nella pagina scrivi `[kuedro vista="12"]`. Se cambi il codice della vista, cambia in tutte le pagine.
* **Blocco «Kuedro 3D»**: incolla il codice nel blocco o scegli una vista salvata.
* **Link da solo**: incolla il link del viewer su una riga vuota, come un video di YouTube.
* **Shortcode con le opzioni**: `[kuedro goal="Cube4x4x4" id="123" spin="1" height="500"]`, `[kuedro piece="X"]`, `[kuedro link="https://…"]`. Le opzioni sono quelle dell'indirizzo del viewer.

Le opzioni scritte nello shortcode vincono su quelle della vista: `[kuedro vista="12" height="300"]`.

Le viste si caricano dal sito di Kuedro: il plugin non contiene il motore 3D e ha sempre l'ultima versione del viewer.

== Installation ==

Plugin, Aggiungi nuovo, Carica plugin, scegli `kuedro-viewer.zip`, Installa, Attiva.

== Changelog ==

= 1.0.0 =
* Prima versione.
