/* ═══════════════════════════════════════════════════════════════
   "Gefällt mir" für News – KGV Harmonie
   Zähler liegen in der Google-Tabelle (Tabellenblatt "Reaktionen"),
   Schreib-/Lesezugriff über ein Google Apps Script (siehe reaktionen_apps_script.gs).

   EINSTELLUNG: Web-App-URL des Apps Scripts hier eintragen (endet auf /exec).
   Solange das Feld leer ist, bleibt die Funktion komplett unsichtbar.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  var LIKE_API = 'https://script.google.com/macros/s/AKfycbyyugzqeCSJ3ciWNs8m43szkErUYO-3h77X-RUcsaUKLWtx_qg8YzYTn1qvfU5ZRLk/exec';

  var LS_KEY = 'kgv_likes';
  var counts = {};
  var countsGeladen = null;

  function key(item) {
    return ((item.Datum || '').trim() + '|' + (item.Titel || '').trim());
  }
  function gelikt() {
    try { return JSON.parse(localStorage.getItem(LS_KEY) || '[]'); } catch (e) { return []; }
  }
  function merken(liste) {
    try { localStorage.setItem(LS_KEY, JSON.stringify(liste)); } catch (e) {}
  }
  function attr(s) {
    return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  }

  var css = document.createElement('style');
  css.textContent =
    '.like-btn{display:inline-flex;align-items:center;gap:.45rem;margin-top:.7rem;padding:.3rem .85rem;font:inherit;font-size:.8rem;font-weight:700;color:var(--green-mid,#3D6B42);background:transparent;border:1.5px solid var(--border,#D4E4D5);border-radius:30px;cursor:pointer;transition:all .2s;}' +
    '.like-btn:hover{border-color:var(--green-mid,#3D6B42);background:rgba(61,107,66,.06);}' +
    '.like-btn.liked{background:var(--green-mid,#3D6B42);border-color:var(--green-mid,#3D6B42);color:#fff;}' +
    '.like-btn .like-count{min-width:1ch;}' +
    '.like-btn[disabled]{opacity:.6;cursor:default;}';
  document.head.appendChild(css);

  function laden() {
    if (!countsGeladen) {
      countsGeladen = fetch(LIKE_API + '?action=counts')
        .then(function (r) { return r.json(); })
        .then(function (d) { counts = d && typeof d === 'object' ? d : {}; })
        .catch(function () { counts = {}; });
    }
    return countsGeladen;
  }

  function anzeigen(btn) {
    var k = btn.getAttribute('data-key');
    var n = counts[k] || 0;
    var an = gelikt().indexOf(k) !== -1;
    btn.classList.toggle('liked', an);
    btn.setAttribute('aria-pressed', an ? 'true' : 'false');
    btn.querySelector('.like-count').textContent = n > 0 ? n : '';
    btn.title = an ? 'Gefällt mir zurücknehmen' : 'Gefällt mir';
  }

  function klick(btn) {
    var k = btn.getAttribute('data-key');
    var liste = gelikt();
    var war = liste.indexOf(k) !== -1;
    // sofort anzeigen
    counts[k] = Math.max(0, (counts[k] || 0) + (war ? -1 : 1));
    if (war) liste.splice(liste.indexOf(k), 1); else liste.push(k);
    merken(liste);
    document.querySelectorAll('.like-btn').forEach(function (b) { if (b.getAttribute('data-key') === k) anzeigen(b); });
    // an Google senden
    fetch(LIKE_API + '?action=' + (war ? 'unlike' : 'like') + '&key=' + encodeURIComponent(k))
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d && typeof d.count === 'number') {
          counts[k] = d.count;
          document.querySelectorAll('.like-btn').forEach(function (b) { if (b.getAttribute('data-key') === k) anzeigen(b); });
        }
      })
      .catch(function () {});
  }

  window.KGVLikes = {
    // Gibt den HTML-Code des Buttons zurück (leer, solange keine API-URL eingetragen ist)
    html: function (item) {
      if (!LIKE_API) return '';
      return '<button type="button" class="like-btn" data-key="' + attr(key(item)) + '" aria-pressed="false">👍 <span class="like-label">Gefällt mir</span> <span class="like-count"></span></button>';
    },
    // Nach dem Einfügen der News aufrufen: füllt Zahlen und aktiviert die Buttons
    init: function (root) {
      if (!LIKE_API) return;
      var buttons = (root || document).querySelectorAll('.like-btn');
      if (!buttons.length) return;
      buttons.forEach(function (b) {
        b.addEventListener('click', function () { klick(b); });
        anzeigen(b);
      });
      laden().then(function () { buttons.forEach(anzeigen); });
    }
  };
})();
