# Plugin WordPress «Kuedro 3D»

Mette nelle pagine di WordPress il codice dato da «Incorpora» nel viewer. L'uso è in `kuedro-viewer/readme.txt`.

| File | Contenuto |
|---|---|
| `kuedro-viewer/kuedro-viewer.php` | Intestazione del plugin (versione) e caricamento dei file |
| `kuedro-viewer/includes/class-view.php` | Dal codice incollato (script, iframe, link) all'iframe, senza WordPress. Gli indirizzi delle pagine sono in `PAGES` e `ADDRESSES`: da cambiare se una pagina del sito si sposta |
| `kuedro-viewer/includes/library.php` | Le viste salvate, menu «Kuedro 3D» |
| `kuedro-viewer/includes/render.php` | Shortcode `[kuedro]`, blocco, link da solo su una riga |
| `kuedro-viewer/block/` | Il blocco nell'editor (JavaScript senza compilazione) |
| `tests/view-test.php` | `php wordpress/tests/view-test.php` (anche in CI, `.github/workflows/wordpress.yml`) |
| `build.sh` | Crea `dist/kuedro-viewer.zip`, da caricare in WordPress |

Le opzioni nuove del viewer passano da sole. Per una versione nuova: cambiare `Version` in `kuedro-viewer.php`, `Stable tag` in
`readme.txt` e `version` in `block/editor.asset.php`.
