/* Démo : imite Gmail, Agenda et Drive en mémoire, avec des données fictives. Le vrai moteur (Code.gs) tourne par-dessus. */
var DEMO = (function () {
  var J = 86400000, now = Date.now(), n = 0, uid = function () { return 'f' + (++n); };
  function blob(o, type, nom) {
    var b = typeof o === 'string' ? fflate.strToU8(o) : o;
    return { getBytes: function () { return b; }, getDataAsString: function () { return fflate.strFromU8(b); }, getName: function () { return nom; }, getContentType: function () { return type; }, getBlob: function () { return this; } };
  }
  var fichiers = {}, envoyes = [], horloge = 0;
  function fichier(nom, o, type) {
    var id = uid(), f = {
      b: blob(o, type, nom), maj: now + (++horloge), type: type,
      getId: function () { return id; }, getName: function () { return nom; },
      getBlob: function () { return f.b; }, getLastUpdated: function () { return new Date(f.maj); },
      setContent: function (s) { f.poser(blob(s, type, nom)); },
      poser: function (b) { f.b = b; f.maj = now + (++horloge); },
      makeCopy: function (t) { return fichier(t, f.b.getBytes(), 'copie'); }
    };
    fichiers[id] = f; return f;
  }
  var X = function (s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;'); };
  function pptx(diapos) {
    var z = {}, u = fflate.strToU8, rel = '', ids = '';
    diapos.forEach(function (ps, i) {
      rel += '<Relationship Id="rId' + (i + 1) + '" Type="slide" Target="slides/slide' + (i + 1) + '.xml"/>';
      ids += '<p:sldId id="' + (256 + i) + '" r:id="rId' + (i + 1) + '"/>';
      z['ppt/slides/slide' + (i + 1) + '.xml'] = u('<p:sld><p:txBody>' + ps.map(function (t) { return '<a:p><a:r><a:rPr/><a:t>' + X(t) + '</a:t></a:r></a:p>'; }).join('') + '</p:txBody></p:sld>');
    });
    z['ppt/presentation.xml'] = u('<p:presentation><p:sldIdLst>' + ids + '</p:sldIdLst></p:presentation>');
    z['ppt/_rels/presentation.xml.rels'] = u('<Relationships>' + rel + '</Relationships>');
    return fflate.zipSync(z);
  }
  var props = {}, declencheurs = [];
  var PDF = 'application/pdf';
  var g = {
    PropertiesService: { getScriptProperties: function () { return { getProperty: function (k) { return props[k] || null; }, setProperty: function (k, v) { props[k] = v; } }; } },
    LockService: { getScriptLock: function () { return { tryLock: function () { return true; }, releaseLock: function () {} }; } },
    Session: { getEffectiveUser: function () { return { getEmail: function () { return 'moi@exemple.fr'; } }; }, getScriptTimeZone: function () { return ''; } },
    ScriptApp: { getProjectTriggers: function () { return declencheurs; }, newTrigger: function (f) { return { timeBased: function () { return this; }, everyHours: function () { return this; }, create: function () { declencheurs.push({ getHandlerFunction: function () { return f; } }); } }; } },
    Utilities: {
      getUuid: function () { return (Math.random().toString(16).slice(2) + Math.random().toString(16).slice(2) + '0000000000000').slice(0, 20); },
      newBlob: blob,
      formatDate: function (d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); },
      unzip: function (b) { var z = fflate.unzipSync(b.getBytes()); return Object.keys(z).map(function (k) { return blob(z[k], '', k); }); },
      zip: function (l, nom) { var z = {}; l.forEach(function (b) { z[b.getName()] = b.getBytes(); }); return blob(fflate.zipSync(z), 'application/zip', nom); }
    },
    DriveApp: {
      createFile: function (nom, c, t) { return fichier(nom, c, t); },
      getFileById: function (id) { if (!fichiers[id]) throw new Error('Fichier introuvable'); return fichiers[id]; },
      getFoldersByName: function () { return { hasNext: function () { return true; }, next: function () { return {}; } }; },
      searchFiles: function (q) {
        var t = q.match(/title contains '((?:\\.|[^'])*)'/)[1].toLowerCase(), l = Object.values(fichiers).filter(function (f) { return f.getName().toLowerCase().indexOf(t) >= 0 && f.type !== 'application/json' && f.type !== 'copie' && (q.indexOf('presentationml') < 0 || /presentationml/.test(f.type)); });
        return { hasNext: function () { return l.length > 0; }, next: function () { return l.shift(); } };
      }
    },
    Drive: { Files: { update: function (r, id, b) { fichiers[id].poser(b); } } }
  };
  /* Messages */
  var fils = [];
  function mail(de, objet, corps, age) {
    var m = { lu: false, getId: function () { return m.id; }, getFrom: function () { return de; }, getReplyTo: function () { return ''; }, getSubject: function () { return objet; }, getPlainBody: function () { return corps; }, getDate: function () { return new Date(now - age); }, isUnread: function () { return !m.lu; }, isDraft: function () { return false; }, markRead: function () { m.lu = true; }, getThread: function () { return { getMessages: function () { return fil; } }; },
      reply: function (t, o) { envoyes.push({ a: de, texte: t, o: o }); fil.push(mailBrut()); } };
    function mailBrut() { return { getId: function () { return 'r' + m.id; }, isDraft: function () { return false; }, getFrom: function () { return 'moi@exemple.fr'; } }; }
    m.id = uid(); var fil = [m]; fils.push(fil); return m;
  }
  mail('Claire Morel <c.morel@lycee-exemple.fr>', 'Intervention pour nos classes de seconde', 'Bonjour,\n\nNous aimerions organiser une intervention auprès de trois classes de seconde au printemps. Seriez-vous disponible en mars ?\n\nCordialement,\nClaire Morel', 2 * 3600000);
  mail('Karim Benali <k.benali@asso-exemple.org>', 'Demande de devis', 'Bonjour,\n\nPourriez-vous nous envoyer un devis pour une journée de formation, pour 12 personnes ?\n\nMerci d’avance,\nKarim', 9 * 3600000);
  mail('"DURAND Sophie" <s.durand@mairie-exemple.fr>', 'Re: Salle du 14', 'Bonjour,\n\nJe vous confirme la réservation de la salle. De quel matériel avez-vous besoin ?\n\nBonne journée', 26 * 3600000);
  mail('Paul Lefort <paul@exemple.net>', 'Une question', 'Bonjour,\n\nJ’ai beaucoup aimé votre passage. Avez-vous un livre à me conseiller pour aller plus loin ?\n\nPaul', 3 * J);
  g.GmailApp = { getAliases: function () { return []; }, search: function () { return fils; }, getMessagesForThreads: function (f) { return f; }, getMessageById: function (id) { return fils.map(function (f) { return f[0]; }).find(function (m) { return m.id === id; }); } };
  /* Agenda */
  var evs = [];
  function ev(titre, j, h, duree, lieu) {
    var d = new Date(); d.setDate(d.getDate() + j); d.setHours(h, 0, 0, 0);
    var e = { id: uid(), d: d.getTime(), titre: titre, getId: function () { return e.id; }, getTitle: function () { return e.titre; }, getLocation: function () { return lieu || ''; }, getStartTime: function () { return new Date(e.d); }, getEndTime: function () { return new Date(e.d + duree * 3600000); }, isAllDayEvent: function () { return false; }, isRecurringEvent: function () { return false; }, getMyStatus: function () { return 'OWNER'; } };
    evs.push(e); return e;
  }
  ev('Formation journée, association Exemple', -1, 9, 7, 'Lyon');
  ev('Lycée Exemple, classes de seconde', 4, 10, 2, 'Villeurbanne');
  ev('Atelier 2h, mairie', 6, 14, 2, 'Salle du conseil');
  ev('Réunion d’équipe', 7, 11, 1);
  ev('Formation journée, centre social', 12, 9, 7, 'Grenoble');
  var cal = { getId: function () { return 'pro'; }, getName: function () { return 'Agenda pro'; }, getEvents: function (a, b) { return evs.filter(function (e) { return e.getEndTime() > a && e.getStartTime() < b; }); } };
  g.CalendarApp = { getDefaultCalendar: function () { return cal; }, getAllCalendars: function () { return [cal, { getId: function () { return 'perso'; }, getName: function () { return 'Personnel'; } }]; }, getCalendarById: function (id) { return id === 'pro' ? cal : { getId: function () { return id; }, getEvents: function () { return []; } }; } };
  Object.assign(globalThis, g);
  function brancher() {
    globalThis.google = { script: { run: (function rendre(ok, ko) { return { withSuccessHandler: function (f) { return rendre(f, ko); }, withFailureHandler: function (f) { return rendre(ok, f); }, api: function (a, b) { setTimeout(function () { var r; try { r = api(a, b); } catch (e) { return ko(e); } ok(r); }, 120); } }; })() } };
  }
  function semer() {
    var T = TYPE_PPTX;
    var pdf = fichier('Présentation des interventions.pdf', 'pdf', PDF), tarifs = fichier('Grille tarifaire.pdf', 'pdf', PDF);
    fichier('Support participants.pdf', 'pdf', PDF);
    var j = [['Bien communiquer en équipe', 'Formation d’une journée'], ['Programme de la journée', 'Quatre ateliers et deux études de cas'], ['L’écoute active', 'Reformuler avant de répondre', 'Dans une enquête fictive, 6 personnes sur 10 se sentent peu écoutées'], ['Contact', 'Écrivez-moi : ancien@exemple.fr']];
    var J1 = fichier('Communication - journée.pptx', pptx(j), T);
    var C2 = fichier('Communication - 2h.pptx', pptx([['Bien communiquer en équipe', 'Version de 2 heures'], j[2], j[3]]), T);
    var AD = fichier('Communication - adultes.pptx', pptx([['Bien communiquer en équipe', 'Version pour adultes'], j[2], j[3]]), T);
    var LY = fichier('Communication - lycée.pptx', pptx([['Bien communiquer en classe', 'Version pour lycéens'], ['Écouter pour de vrai', 'Dans une enquête fictive, 6 élèves sur 10 se sentent peu écoutés'], j[3]]), T);
    var mod = JSON.parse(api('charger')).modeles;
    mod[0].pieces = [{ id: pdf.getId(), nom: pdf.getName() }]; api('enregistrer', JSON.stringify(['modeles', mod[0]]));
    mod[1].pieces = [{ id: tarifs.getId(), nom: tarifs.getName() }]; api('enregistrer', JSON.stringify(['modeles', mod[1]]));
    api('signature', '["Camille Exemple"]');
    api('enregistrer', JSON.stringify(['todos', { id: 't1', texte: 'Relancer l’imprimeur', echeance: Utilities.formatDate(new Date()), fait: false }]));
    api('enregistrerFamille', JSON.stringify([{ nom: 'Communication', membres: [[J1, 'Journée'], [C2, '2 heures'], [AD, 'Adultes'], [LY, 'Lycée']].map(function (x) { return { id: x[0].getId(), nom: x[1] }; }) }]));
    j[2][2] = 'Dans une enquête fictive, 7 personnes sur 10 se sentent peu écoutées'; j[3][1] = 'Écrivez-moi : nouveau@exemple.fr'; j[2].push('Exercice : trois minutes sans interrompre');
    J1.poser(blob(pptx(j), T, 'x'));
  }
  return { fichiers: fichiers, envoyes: envoyes, evs: evs, fichier: fichier, blob: blob, semer: semer, brancher: brancher };
})();
