/* ═══════════════════════════════════════════════════════════════
   "Gefällt mir" und Kommentare unter den News – KGV Harmonie
   Daten liegen in der Google-Tabelle (Blätter "Reaktionen" und "Kommentare"),
   Zugriff über ein Google Apps Script (siehe reaktionen_apps_script.gs).

   EINSTELLUNG: Web-App-URL des Apps Scripts (endet auf /exec).
   Ist das Feld leer, bleibt alles unsichtbar.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  var LIKE_API = 'https://script.google.com/macros/s/AKfycbyyugzqeCSJ3ciWNs8m43szkErUYO-3h77X-RUcsaUKLWtx_qg8YzYTn1qvfU5ZRLk/exec';

  var LS_LIKES = 'kgv_likes', LS_NAME = 'kgv_kommentar_name', LS_LAST = 'kgv_kommentar_zeit';
  var likes = {}, kommentare = {}, kommentareAktiv = false, geladen = null;

  function key(item) { return ((item.Datum || '').trim() + '|' + (item.Titel || '').trim()); }
  function attr(s) { return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }
  function ls(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {}
    return null;
  }
  function gelikt() { try { return JSON.parse(ls(LS_LIKES) || '[]'); } catch (e) { return []; } }

  var css = document.createElement('style');
  css.textContent =
    '.react-bar{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:.7rem;}' +
    '.like-btn,.cmt-toggle{display:inline-flex;align-items:center;gap:.45rem;padding:.3rem .85rem;font:inherit;font-size:.8rem;font-weight:700;color:var(--green-mid,#3D6B42);background:transparent;border:1.5px solid var(--border,#D4E4D5);border-radius:30px;cursor:pointer;transition:all .2s;}' +
    '.like-btn:hover,.cmt-toggle:hover{border-color:var(--green-mid,#3D6B42);background:rgba(61,107,66,.06);}' +
    '.like-btn.liked,.cmt-toggle.open{background:var(--green-mid,#3D6B42);border-color:var(--green-mid,#3D6B42);color:#fff;}' +
    '.like-btn .like-count:empty{display:none;}' +
    '.cmt-box{flex-basis:100%;margin-top:.4rem;padding:.9rem 1rem;background:rgba(61,107,66,.05);border:1px solid var(--border,#D4E4D5);border-radius:6px;font-size:.88rem;text-align:left;}' +
    '.cmt-item{padding:.55rem 0;border-bottom:1px solid var(--border,#D4E4D5);}' +
    '.cmt-item:last-of-type{border-bottom:none;}' +
    '.cmt-meta{font-size:.74rem;color:var(--text-muted,#6B7B6E);}' +
    '.cmt-meta strong{color:var(--green-deep,#2A4A2E);font-size:.84rem;}' +
    '.cmt-text{white-space:pre-wrap;word-wrap:break-word;color:var(--text-body,#3A3A3A);margin-top:.15rem;line-height:1.5;}' +
    '.cmt-empty{color:var(--text-muted,#6B7B6E);font-style:italic;padding:.3rem 0 .6rem;}' +
    '.cmt-form{margin-top:.8rem;display:flex;flex-direction:column;gap:.5rem;}' +
    '.cmt-form input[type=text],.cmt-form textarea{width:100%;padding:.55rem .7rem;font:inherit;font-size:.88rem;border:1px solid var(--border,#D4E4D5);border-radius:4px;background:#fff;}' +
    '.cmt-form textarea{min-height:80px;resize:vertical;}' +
    '.cmt-form .cmt-hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden;}' +
    '.cmt-send{align-self:flex-start;padding:.5rem 1.2rem;font:inherit;font-size:.82rem;font-weight:700;color:#fff;background:var(--green-mid,#3D6B42);border:none;border-radius:4px;cursor:pointer;}' +
    '.cmt-send[disabled]{opacity:.6;cursor:default;}' +
    '.cmt-hint{font-size:.72rem;color:var(--text-muted,#6B7B6E);line-height:1.4;}' +
    '.cmt-hint a{text-decoration:underline;}' +
    '.cmt-msg{font-size:.8rem;min-height:1.1em;}' +
    '.cmt-msg.err{color:#A4262C;} .cmt-msg.ok{color:var(--green-mid,#3D6B42);}';
  document.head.appendChild(css);

  function laden() {
    if (!geladen) {
      geladen = fetch(LIKE_API + '?action=all')
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (d && d.likes) { likes = d.likes; kommentare = d.comments || {}; kommentareAktiv = true; }
          else if (d && typeof d === 'object') { likes = d; }   // ältere Skript-Version: nur Gefällt-mir
        })
        .catch(function () {});
    }
    return geladen;
  }

  // ── Gefällt mir ──────────────────────────────────────────────
  function likeAnzeigen(btn) {
    var k = btn.getAttribute('data-key');
    var n = likes[k] || 0, an = gelikt().indexOf(k) !== -1;
    btn.classList.toggle('liked', an);
    btn.setAttribute('aria-pressed', an ? 'true' : 'false');
    btn.querySelector('.like-count').textContent = n > 0 ? n : '';
    btn.title = an ? 'Gefällt mir zurücknehmen' : 'Gefällt mir';
  }
  function alleLikeButtons(k, fn) {
    document.querySelectorAll('.like-btn').forEach(function (b) { if (b.getAttribute('data-key') === k) fn(b); });
  }
  function likeKlick(btn) {
    var k = btn.getAttribute('data-key');
    var liste = gelikt(), war = liste.indexOf(k) !== -1;
    likes[k] = Math.max(0, (likes[k] || 0) + (war ? -1 : 1));
    if (war) liste.splice(liste.indexOf(k), 1); else liste.push(k);
    ls(LS_LIKES, JSON.stringify(liste));
    alleLikeButtons(k, likeAnzeigen);
    fetch(LIKE_API + '?action=' + (war ? 'unlike' : 'like') + '&key=' + encodeURIComponent(k))
      .then(function (r) { return r.json(); })
      .then(function (d) { if (d && typeof d.count === 'number') { likes[k] = d.count; alleLikeButtons(k, likeAnzeigen); } })
      .catch(function () {});
  }

  // ── Kommentare ───────────────────────────────────────────────
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function kommentarZeile(c) {
    var d = el('div', 'cmt-item');
    var m = el('div', 'cmt-meta');
    m.appendChild(el('strong', '', c.n));
    m.appendChild(document.createTextNode(' · ' + c.d));
    d.appendChild(m);
    d.appendChild(el('div', 'cmt-text', c.t));
    return d;
  }
  function zaehlerText(k) {
    var n = (kommentare[k] || []).length;
    return '💬 Kommentare' + (n ? ' (' + n + ')' : '');
  }

  function kommentarBox(bar, k, toggle) {
    var box = el('div', 'cmt-box');
    var liste = el('div', 'cmt-list');
    function zeichneListe() {
      liste.innerHTML = '';
      var arr = kommentare[k] || [];
      if (!arr.length) liste.appendChild(el('div', 'cmt-empty', 'Noch keine Kommentare. Schreib den ersten!'));
      arr.forEach(function (c) { liste.appendChild(kommentarZeile(c)); });
      toggle.textContent = zaehlerText(k);
    }
    zeichneListe();
    box.appendChild(liste);

    var form = el('form', 'cmt-form');
    form.setAttribute('novalidate', '');
    var name = el('input'); name.type = 'text'; name.maxLength = 40; name.placeholder = 'Dein Name (z. B. Vorname und Gartennummer)'; name.setAttribute('aria-label', 'Name'); name.autocomplete = 'name';
    name.value = ls(LS_NAME) || '';
    var text = el('textarea'); text.maxLength = 500; text.placeholder = 'Dein Kommentar …'; text.setAttribute('aria-label', 'Kommentar');
    var hp = el('input', 'cmt-hp'); hp.type = 'text'; hp.name = 'website'; hp.tabIndex = -1; hp.autocomplete = 'off'; hp.setAttribute('aria-hidden', 'true');
    var send = el('button', 'cmt-send', 'Kommentar senden'); send.type = 'submit';
    var msg = el('div', 'cmt-msg');
    var hint = el('div', 'cmt-hint');
    hint.innerHTML = 'Name und Kommentar sind danach für alle sichtbar. Bitte freundlich bleiben und keine privaten Daten anderer schreiben. Mehr dazu in der <a href="datenschutz.html">Datenschutzerklärung</a>.';
    [name, text, hp, send, msg, hint].forEach(function (x) { form.appendChild(x); });
    box.appendChild(form);

    var geoeffnet = Date.now();
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      msg.className = 'cmt-msg';
      var n = name.value.trim(), t = text.value.trim();
      if (n.length < 2 || t.length < 2) { msg.textContent = 'Bitte Name und Kommentar ausfüllen.'; msg.className = 'cmt-msg err'; return; }
      var letzte = Number(ls(LS_LAST) || 0);
      if (Date.now() - letzte < 30000) { msg.textContent = 'Bitte einen Moment warten, bevor du erneut schreibst.'; msg.className = 'cmt-msg err'; return; }
      send.disabled = true; msg.textContent = 'Wird gesendet …';
      fetch(LIKE_API, { method: 'POST', body: JSON.stringify({ action: 'comment', key: k, name: n, text: t, hp: hp.value, t: Date.now() - geoeffnet }) })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (d && d.ok) {
            if (d.comment) { (kommentare[k] = kommentare[k] || []).push(d.comment); }
            ls(LS_NAME, n); ls(LS_LAST, String(Date.now()));
            text.value = ''; zeichneListe();
            msg.textContent = 'Danke, dein Kommentar ist online.'; msg.className = 'cmt-msg ok';
          } else {
            msg.textContent = (d && d.error) || 'Das hat leider nicht geklappt.'; msg.className = 'cmt-msg err';
          }
        })
        .catch(function () { msg.textContent = 'Das hat leider nicht geklappt. Bitte später noch einmal versuchen.'; msg.className = 'cmt-msg err'; })
        .then(function () { send.disabled = false; });
    });
    return box;
  }

  window.KGVLikes = {
    // Platzhalter für die Leiste unter einer News (leer, solange keine API-URL eingetragen ist)
    html: function (item) {
      if (!LIKE_API) return '';
      return '<div class="react-bar" data-key="' + attr(key(item)) + '"></div>';
    },
    // Nach dem Einfügen der News aufrufen
    init: function (root) {
      if (!LIKE_API) return;
      var bars = (root || document).querySelectorAll('.react-bar');
      if (!bars.length) return;
      var paare = [];
      bars.forEach(function (bar) {
        var k = bar.getAttribute('data-key');
        var like = el('button', 'like-btn'); like.type = 'button'; like.setAttribute('data-key', k); like.setAttribute('aria-pressed', 'false');
        like.setAttribute('aria-label', 'Gefällt mir');
        like.innerHTML = '👍<span class="like-count"></span>';
        like.addEventListener('click', function () { likeKlick(like); });
        bar.appendChild(like); likeAnzeigen(like);
        paare.push([bar, k]);
      });
      laden().then(function () {
        document.querySelectorAll('.like-btn').forEach(likeAnzeigen);
        if (!kommentareAktiv) return;
        paare.forEach(function (p) {
          var bar = p[0], k = p[1];
          var toggle = el('button', 'cmt-toggle', zaehlerText(k)); toggle.type = 'button';
          var box = null;
          toggle.addEventListener('click', function () {
            if (box) { bar.removeChild(box); box = null; toggle.classList.remove('open'); toggle.textContent = zaehlerText(k); return; }
            box = kommentarBox(bar, k, toggle); bar.appendChild(box); toggle.classList.add('open');
          });
          bar.insertBefore(toggle, bar.children[1] || null);
        });
        document.dispatchEvent(new Event('kgv-reactions-ready'));
      });
    }
  };
})();
