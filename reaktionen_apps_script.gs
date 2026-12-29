/**
 * Reaktionen und Kommentare für die News der KGV Harmonie
 *
 * Gehört in die Google-Tabelle mit den News (Erweiterungen → Apps Script).
 * Legt automatisch zwei Tabellenblätter an:
 *   "Reaktionen"  – Spalten: Schlüssel, Anzahl            (Gefällt-mir-Zähler)
 *   "Kommentare"  – Spalten: Zeit, Schlüssel, Name, Kommentar, Ausgeblendet
 *
 * Kommentare sind sofort sichtbar. Unpassende Kommentare ausblenden:
 * in Spalte "Ausgeblendet" ein "ja" eintragen (oder die ganze Zeile löschen).
 *
 * Gezählt/kommentiert werden nur News aus dem ERSTEN Tabellenblatt
 * (Schlüssel = Datum|Titel). Wird Datum oder Titel einer News später geändert,
 * beginnen Zähler und Kommentarliste für sie neu.
 */
var BLATT_LIKES = 'Reaktionen';
var BLATT_KOMMENTARE = 'Kommentare';
var MAX_NAME = 40;
var MAX_TEXT = 500;
var MAX_PRO_STUNDE = 30;     // höchstens so viele neue Kommentare pro Stunde (Spam-Bremse)
var ANZEIGE_MAX = 30;        // so viele Kommentare pro News werden angezeigt (die neuesten)

function likesBlatt_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(BLATT_LIKES);
  if (!sh) {
    sh = ss.insertSheet(BLATT_LIKES);
    sh.appendRow(['Schlüssel', 'Anzahl']);
  }
  return sh;
}

function kommentarBlatt_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(BLATT_KOMMENTARE);
  if (!sh) {
    sh = ss.insertSheet(BLATT_KOMMENTARE);
    sh.getRange('A:E').setNumberFormat('@');          // alles als Text (verhindert Formel-Einschleusung)
    sh.appendRow(['Zeit', 'Schlüssel', 'Name', 'Kommentar', 'Ausgeblendet']);
    sh.setFrozenRows(1);
  }
  return sh;
}

// Alle gültigen News-Schlüssel (Datum|Titel) aus dem ersten Tabellenblatt
function gueltigeSchluessel_() {
  var news = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  var werte = news.getDataRange().getDisplayValues();
  var kopf = werte[0];
  var iDatum = kopf.indexOf('Datum'), iTitel = kopf.indexOf('Titel');
  var set = {};
  for (var r = 1; r < werte.length; r++) {
    var t = String(werte[r][iTitel] || '').trim();
    if (t) set[String(werte[r][iDatum] || '').trim() + '|' + t] = true;
  }
  return set;
}

function alleLikes_() {
  var z = {};
  var w = likesBlatt_().getDataRange().getValues();
  for (var r = 1; r < w.length; r++) z[w[r][0]] = Number(w[r][1]) || 0;
  return z;
}

function alleKommentare_() {
  var out = {};
  var w = kommentarBlatt_().getDataRange().getValues();
  for (var r = 1; r < w.length; r++) {
    if (String(w[r][4]).trim().toLowerCase() === 'ja') continue;   // ausgeblendet
    var k = w[r][1];
    if (!out[k]) out[k] = [];
    out[k].push({ n: String(w[r][2]), t: String(w[r][3]), d: String(w[r][0]).substring(0, 10) });
  }
  for (var key in out) { if (out[key].length > ANZEIGE_MAX) out[key] = out[key].slice(-ANZEIGE_MAX); }
  return out;
}

function antwort_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function bereinigen_(s, max) {
  s = String(s || '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/\r\n?/g, '\n').trim();
  return s.length > max ? s.substring(0, max) : s;
}

function doGet(e) {
  var aktion = (e.parameter.action || 'counts');

  if (aktion === 'like' || aktion === 'unlike') {
    var schluessel = String(e.parameter.key || '').trim();
    if (!gueltigeSchluessel_()[schluessel]) return antwort_({ error: 'unbekannte News' });

    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      var sh = likesBlatt_();
      var daten = sh.getDataRange().getValues();
      var zeile = -1;
      for (var r = 1; r < daten.length; r++) { if (daten[r][0] === schluessel) { zeile = r + 1; break; } }
      var neu;
      if (zeile === -1) {
        neu = aktion === 'like' ? 1 : 0;
        sh.appendRow([schluessel, neu]);
      } else {
        var alt = Number(sh.getRange(zeile, 2).getValue()) || 0;
        neu = Math.max(0, alt + (aktion === 'like' ? 1 : -1));
        sh.getRange(zeile, 2).setValue(neu);
      }
      return antwort_({ count: neu });
    } finally {
      lock.releaseLock();
    }
  }

  if (aktion === 'all') return antwort_({ likes: alleLikes_(), comments: alleKommentare_() });
  return antwort_(alleLikes_());   // alte Variante: nur Gefällt-mir-Zähler
}

function doPost(e) {
  var d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return antwort_({ error: 'Ungültige Anfrage.' }); }
  if (d.action !== 'comment') return antwort_({ error: 'Unbekannte Aktion.' });

  // Spam-Schutz: verstecktes Feld muss leer sein, Formular muss mindestens 3 Sekunden offen gewesen sein
  if (d.hp || !(Number(d.t) >= 3000)) return antwort_({ ok: true, comment: null });

  var schluessel = String(d.key || '').trim();
  var name = bereinigen_(d.name, MAX_NAME).replace(/\n/g, ' ');
  var text = bereinigen_(d.text, MAX_TEXT);
  if (name.length < 2 || text.length < 2) return antwort_({ error: 'Bitte Name und Kommentar ausfüllen.' });
  if (!gueltigeSchluessel_()[schluessel]) return antwort_({ error: 'Diese Meldung gibt es nicht mehr.' });

  // Spam-Bremse: Gesamtzahl pro Stunde und doppelte Kommentare
  var cache = CacheService.getScriptCache();
  var stundeKey = 'rate_' + Math.floor(Date.now() / 3600000);
  var anzahl = Number(cache.get(stundeKey) || 0);
  if (anzahl >= MAX_PRO_STUNDE) return antwort_({ error: 'Gerade sind zu viele Kommentare eingegangen. Bitte später noch einmal versuchen.' });
  var dupKey = 'dup_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, schluessel + '|' + text));
  if (cache.get(dupKey)) return antwort_({ error: 'Diesen Kommentar gibt es schon.' });

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var jetzt = Utilities.formatDate(new Date(), 'Europe/Berlin', 'dd.MM.yyyy HH:mm');
    var sh = kommentarBlatt_();
    var zeile = sh.getLastRow() + 1;
    var bereich = sh.getRange(zeile, 1, 1, 5);
    bereich.setNumberFormat('@');
    bereich.setValues([[jetzt, schluessel, name, text, '']]);
    cache.put(stundeKey, String(anzahl + 1), 3600);
    cache.put(dupKey, '1', 600);
  } finally {
    lock.releaseLock();
  }

  // Benachrichtigung an den Besitzer der Tabelle (darf ruhig scheitern)
  try {
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(),
      'Neuer Kommentar auf kgv-harmonie.de',
      'Neuer Kommentar zu: ' + schluessel + '\n\nVon: ' + name + '\n\n' + text +
      '\n\nAusblenden: in der Tabelle, Blatt "Kommentare", in Spalte "Ausgeblendet" ein "ja" eintragen.');
  } catch (err) {}

  return antwort_({ ok: true, comment: { n: name, t: text, d: jetzt.substring(0, 10) } });
}

/**
 * Einmalig im Apps-Script-Editor ausführen (Funktion auswählen → "Ausführen"),
 * damit Google nach allen nötigen Berechtigungen fragt (Tabelle, E-Mail).
 * Danach unter "Bereitstellen → Bereitstellungen verwalten" eine neue Version bereitstellen.
 */
function einmalAutorisieren() {
  kommentarBlatt_();
  likesBlatt_();
  Logger.log('E-Mails heute noch möglich: ' + MailApp.getRemainingDailyQuota());
}
