/* Traduit les appels du moteur vers les API Gmail, Agenda et Drive.
   Tourne dans un Web Worker : les requêtes synchrones n'y bloquent pas la page. */
var jeton = '';
var G = (function () {
  var GM = 'https://gmail.googleapis.com/gmail/v1/users/me/', DR = 'https://www.googleapis.com/drive/v3/files', UP = 'https://www.googleapis.com/upload/drive/v3/files', CA = 'https://www.googleapis.com/calendar/v3/';
  var PARTAGE = 'supportsAllDrives=true', CHAMPS = 'fields=id,name,mimeType,modifiedTime';
  var enc = encodeURIComponent, cache = {};

  function erreur(statut, texte) {
    if (statut === 401) return new Error('Votre session Google a expiré. Reconnectez-vous, puis recommencez.');
    var m = ''; try { m = JSON.parse(texte).error.message; } catch (e) { /* réponse non JSON */ }
    if (statut === 404) return new Error('Fichier introuvable ou non partagé avec ce compte.');
    if (statut === 403 && /has not been used|disabled/.test(m)) return new Error('Une des API Google n’est pas activée (étape 2 du guide). ' + m);
    return new Error('Google a refusé la demande (' + statut + '). ' + m);
  }
  function requete(methode, url, corps, type, binaire) {
    for (var essai = 0; ; essai++) {
      var x = new XMLHttpRequest();
      x.open(methode, url, false);
      if (binaire) x.responseType = 'arraybuffer';
      x.setRequestHeader('Authorization', 'Bearer ' + jeton);
      if (type) x.setRequestHeader('Content-Type', type);
      try { x.send(corps == null ? null : corps); } catch (e) { throw new Error('Pas de connexion à Google. Vérifiez votre réseau.'); }
      if (x.status >= 200 && x.status < 300) return x;
      /* On ne relance que les lectures : un envoi ne doit jamais partir deux fois. */
      if (methode === 'GET' && essai < 3 && (x.status === 429 || x.status >= 500)) { var fin = Date.now() + 500 * Math.pow(2, essai); while (Date.now() < fin); continue; }
      throw erreur(x.status, binaire ? fflate.strFromU8(new Uint8Array(x.response || 0)) : x.responseText);
    }
  }
  function json(methode, url, objet) {
    var t = requete(methode, url, objet ? JSON.stringify(objet) : null, objet ? 'application/json' : '').responseText;
    return t ? JSON.parse(t) : {};
  }
  function octets(o) { return typeof o === 'string' ? fflate.strToU8(o) : o; }
  function blob(o, type, nom) {
    var b = octets(o);
    return { getBytes: function () { return b; }, getDataAsString: function () { return fflate.strFromU8(b); }, getName: function () { return nom; }, getContentType: function () { return type; } };
  }
  function base64(b) {
    var s = ''; for (var i = 0; i < b.length; i += 32766) s += btoa(String.fromCharCode.apply(null, b.subarray(i, i + 32766)));
    return s;
  }
  function deBase64url(s) {
    var t = atob(s.replace(/-/g, '+').replace(/_/g, '/')), b = new Uint8Array(t.length);
    for (var i = 0; i < t.length; i++) b[i] = t.charCodeAt(i);
    return fflate.strFromU8(b);
  }

  /* ---- Drive ---- */
  function televerser(idF, meta, b, type) {
    var url = UP + (idF ? '/' + enc(idF) : '') + '?uploadType=resumable&' + PARTAGE + '&' + CHAMPS;
    var x = requete(idF ? 'PATCH' : 'POST', url, JSON.stringify(meta), 'application/json');
    return JSON.parse(requete('PUT', x.getResponseHeader('Location'), octets(b), type).responseText);
  }
  function fichier(f) {
    var natif = /^application\/vnd\.google-apps/.test(f.mimeType);
    return {
      getId: function () { return f.id; }, getName: function () { return f.name; },
      getLastUpdated: function () { return new Date(f.modifiedTime); },
      getBlob: function () {
        var u = DR + '/' + enc(f.id) + (natif ? '/export?mimeType=application/pdf' : '?alt=media&' + PARTAGE);
        return blob(new Uint8Array(requete('GET', u, null, '', true).response), natif ? 'application/pdf' : f.mimeType, natif ? f.name + '.pdf' : f.name);
      },
      setContent: function (s) { f = televerser(f.id, {}, s, f.mimeType); },
      makeCopy: function (nom, dossier) { return fichier(json('POST', DR + '/' + enc(f.id) + '/copy?' + PARTAGE + '&' + CHAMPS, { name: nom, parents: [dossier.getId()] })); }
    };
  }
  function lister(q, ordre) {
    return json('GET', DR + '?pageSize=30&' + PARTAGE + '&includeItemsFromAllDrives=true&orderBy=' + ordre + '&fields=files(id,name,mimeType,modifiedTime)&q=' + enc(q)).files || [];
  }
  function iterateur(l) { l = l.slice(); return { hasNext: function () { return l.length > 0; }, next: function () { return fichier(l.shift()); } }; }
  function quote(s) { return "'" + s.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'"; }

  /* ---- Gmail ---- */
  function entete(m, nom) {
    var h = (m.payload.headers || []).filter(function (x) { return x.name.toLowerCase() === nom; })[0];
    return h ? h.value : '';
  }
  function partie(p, type) {
    if (p.mimeType === type && !p.filename && p.body && p.body.data) return deBase64url(p.body.data);
    for (var i = 0; i < (p.parts || []).length; i++) { var t = partie(p.parts[i], type); if (t) return t; }
    return '';
  }
  function texteDuHtml(h) {
    return h.replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, '').replace(/\s+/g, ' ').replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d)>/gi, '\n').replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').replace(/ *\n */g, '\n').trim();
  }
  /* En-têtes accentués, par morceaux de moins de 75 caractères (RFC 2047). */
  function mime(s) {
    s = s.replace(/[\r\n]+/g, ' ');
    if (/^[\x20-\x7e]*$/.test(s)) return s;
    var l = [], c = '';
    Array.from(s).forEach(function (x) { if (octets(c + x).length > 42) { l.push(c); c = ''; } c += x; });
    return l.concat(c).map(function (x) { return '=?UTF-8?B?' + base64(octets(x)) + '?='; }).join('\r\n ');
  }
  function lignes(s) { return s.replace(/.{1,76}/g, '$&\r\n'); }
  function adresses() {
    if (!cache.envoi) { try { cache.envoi = json('GET', GM + 'settings/sendAs').sendAs || []; } catch (e) { cache.envoi = []; } }
    return cache.envoi;
  }
  function composer(m, texte, o) {
    var B = 'mb' + crypto.randomUUID().replace(/-/g, ''), A = B + 'a';
    var a = ((entete(m, 'reply-to') || entete(m, 'from')).match(/[^\s<>",;:()]+@[^\s<>",;:()]+/g) || []).filter(function (x, i, t) { return t.indexOf(x) === i; });
    if (!a.length) throw new Error('Adresse du destinataire illisible. Le message n’est pas parti.');
    var objet = entete(m, 'subject'), mid = entete(m, 'message-id').replace(/[\r\n]+/g, ' ');
    var de = adresses().filter(function (x) { return x.isDefault; })[0];
    var h = ['MIME-Version: 1.0', 'To: ' + a.join(', '), 'Subject: ' + mime(/^re\s*:/i.test(objet) ? objet : 'Re: ' + objet)];
    if (de) {
      var nom = mime(de.displayName || '');
      h.push('From: ' + (nom ? (/^=\?/.test(nom) ? nom : '"' + nom.replace(/["\\]/g, '') + '"') + ' ' : '') + '<' + de.sendAsEmail + '>');
    }
    if (mid) h.push('In-Reply-To: ' + mid, 'References: ' + (entete(m, 'references').replace(/\s+/g, ' ') + ' ' + mid).trim().split(' ').join('\r\n '));
    function corps(type, t) { return '--' + A + '\r\nContent-Type: ' + type + '; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n' + lignes(base64(octets(t))) + '\r\n'; }
    return h.join('\r\n') + '\r\nContent-Type: multipart/mixed; boundary="' + B + '"\r\n\r\n--' + B + '\r\nContent-Type: multipart/alternative; boundary="' + A + '"\r\n\r\n'
      + corps('text/plain', texte) + corps('text/html', o.htmlBody) + '--' + A + '--\r\n'
      + (o.attachments || []).map(function (p) {
        var n = p.getName(), ascii = n.normalize('NFD').replace(/[^\x20-\x7e]/g, '').replace(/["\\]/g, '');
        return '--' + B + '\r\nContent-Type: ' + (p.getContentType() || 'application/octet-stream') + '\r\nContent-Transfer-Encoding: base64\r\nContent-Disposition: attachment; filename="' + ascii + '";\r\n filename*=UTF-8\'\'' + enc(n).replace(/['()*]/g, function (c) { return '%' + c.charCodeAt(0).toString(16); }) + '\r\n\r\n' + lignes(base64(p.getBytes())) + '\r\n';
      }).join('') + '--' + B + '--';
  }
  function message(m) {
    var e = function (n) { return function () { return entete(m, n); }; }, a = function (l) { return (m.labelIds || []).indexOf(l) >= 0; };
    return {
      getId: function () { return m.id; }, getFrom: e('from'), getReplyTo: e('reply-to'), getSubject: e('subject'),
      getDate: function () { return new Date(+m.internalDate); }, isUnread: function () { return a('UNREAD'); }, isDraft: function () { return a('DRAFT') || a('TRASH'); },
      getPlainBody: function () { return partie(m.payload, 'text/plain') || texteDuHtml(partie(m.payload, 'text/html')); },
      getThread: function () { return { getMessages: function () { return json('GET', GM + 'threads/' + enc(m.threadId) + '?format=metadata').messages.map(message); } }; },
      markRead: function () { json('POST', GM + 'messages/' + enc(m.id) + '/modify', { removeLabelIds: ['UNREAD'] }); },
      reply: function (texte, o) {
        var L = 'env' + crypto.randomUUID();
        requete('POST', 'https://gmail.googleapis.com/upload/gmail/v1/users/me/messages/send?uploadType=multipart',
          '--' + L + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify({ threadId: m.threadId }) + '\r\n--' + L + '\r\nContent-Type: message/rfc822\r\n\r\n' + composer(m, texte, o) + '\r\n--' + L + '--',
          'multipart/related; boundary="' + L + '"');
      }
    };
  }

  /* ---- Agenda ---- */
  function calendrier(c) {
    return {
      getId: function () { return c.id; }, getName: function () { return c.summaryOverride || c.summary; },
      getEvents: function (a, b) {
        var l = [], page = '';
        do {
          var r = json('GET', CA + 'calendars/' + enc(c.id) + '/events?singleEvents=true&orderBy=startTime&maxResults=250&timeMin=' + enc(a.toISOString()) + '&timeMax=' + enc(b.toISOString()) + (page ? '&pageToken=' + enc(page) : ''));
          l = l.concat(r.items || []); page = r.nextPageToken;
        } while (page);
        return l.filter(function (e) { return e.status !== 'cancelled' && e.start && e.eventType !== 'workingLocation'; }).map(function (e) {
          var d = function (x) { if (x.dateTime) return new Date(x.dateTime); var p = x.date.split('-'); return new Date(p[0], p[1] - 1, p[2]); };
          var moi = (e.attendees || []).filter(function (x) { return x.self; })[0];
          return {
            /* Chaque occurrence a son propre identifiant, stable si elle est déplacée. */
            getId: function () { return e.id; }, isRecurringEvent: function () { return false; },
            getTitle: function () { return e.summary || '(sans titre)'; }, getLocation: function () { return e.location || ''; },
            getStartTime: function () { return d(e.start); }, getEndTime: function () { return d(e.end); }, isAllDayEvent: function () { return !!e.start.date; },
            getMyStatus: function () { return moi && moi.responseStatus === 'declined' ? 'NO' : 'YES'; }
          };
        });
      }
    };
  }
  function calendriers() {
    if (!cache.cals) cache.cals = json('GET', CA + 'users/me/calendarList?maxResults=250').items || [];
    return cache.cals;
  }

  var ids = {};
  return {
    /* Lit les conversations en parallèle avant l'affichage des messages. */
    precharger: async function () {
      cache.fils = null; cache.cals = null;
      var q = 'in:inbox newer_than:21d -category:promotions -category:social';
      var l = json('GET', GM + 'threads?maxResults=30&q=' + enc(q)).threads || [], res = [], i = 0;
      async function suite() {
        while (i < l.length) {
          var k = i++, r;
          for (var essai = 0; ; essai++) {
            r = await fetch(GM + 'threads/' + enc(l[k].id) + '?format=full', { headers: { Authorization: 'Bearer ' + jeton } });
            if (r.ok) break;
            if (essai >= 3 || (r.status !== 429 && r.status < 500)) throw erreur(r.status, await r.text());
            await new Promise(function (ok) { setTimeout(ok, 500 * Math.pow(2, essai)); });
          }
          res[k] = (await r.json()).messages.map(message);
        }
      }
      await Promise.all([suite(), suite(), suite(), suite(), suite()]);
      cache.fils = res;
    },
    services: {
      PropertiesService: { getScriptProperties: function () { return {
        getProperty: function (k) { if (!ids[k]) { var f = lister('name = ' + quote(FICHIERS[k]) + " and trashed = false and 'me' in owners", 'createdTime')[0]; if (f) ids[k] = f.id; } return ids[k] || null; },
        setProperty: function (k, v) { ids[k] = v; }
      }; } },
      LockService: { getScriptLock: function () { return { tryLock: function () { return true; }, releaseLock: function () {} }; } },
      Session: { getEffectiveUser: function () { return { getEmail: function () { return cache.moi || (cache.moi = json('GET', GM + 'profile').emailAddress); } }; }, getScriptTimeZone: function () { return ''; } },
      ScriptApp: { getProjectTriggers: function () { return [{ getHandlerFunction: function () { return 'tacheHoraire'; } }]; } },
      Utilities: {
        getUuid: function () { return crypto.randomUUID(); }, newBlob: blob,
        formatDate: function (d, z, f) {
          var p = function (x) { return String(x).padStart(2, '0'); }, j = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
          return f === 'yyyy-MM-dd' ? j : j + ' ' + p(d.getHours()) + '-' + p(d.getMinutes());
        },
        unzip: function (b) { var z = fflate.unzipSync(b.getBytes()); return Object.keys(z).map(function (k) { return blob(z[k], '', k); }); },
        zip: function (l, nom) { var z = {}; l.forEach(function (b) { z[b.getName()] = b.getBytes(); }); return blob(fflate.zipSync(z), 'application/zip', nom); }
      },
      DriveApp: {
        getFileById: function (id) { return fichier(json('GET', DR + '/' + enc(id) + '?' + PARTAGE + '&' + CHAMPS)); },
        createFile: function (nom, c, type) { return fichier(televerser('', { name: nom, mimeType: type }, c, type)); },
        getFoldersByName: function (n) { return iterateur(lister('name = ' + quote(n) + " and mimeType = 'application/vnd.google-apps.folder' and trashed = false and 'me' in owners", 'createdTime')); },
        createFolder: function (n) { return fichier(json('POST', DR + '?' + CHAMPS, { name: n, mimeType: 'application/vnd.google-apps.folder' })); },
        searchFiles: function (q) { return iterateur(lister(q.replace(/^title contains/, 'name contains'), 'modifiedTime desc')); }
      },
      Drive: { Files: { update: function (r, id, b) { return televerser(id, r, b.getBytes(), b.getContentType()); } } },
      GmailApp: {
        getAliases: function () { return adresses().map(function (x) { return x.sendAsEmail; }); },
        search: function () { return cache.fils || []; }, getMessagesForThreads: function (f) { return f; },
        getMessageById: function (id) { return message(json('GET', GM + 'messages/' + enc(id) + '?format=full')); }
      },
      CalendarApp: {
        getAllCalendars: function () { return calendriers().map(calendrier); },
        getDefaultCalendar: function () { return calendrier(calendriers().filter(function (c) { return c.primary; })[0]); },
        getCalendarById: function (id) { var c = calendriers().filter(function (x) { return x.id === id; })[0]; return c ? calendrier(c) : null; }
      }
    }
  };
})();
