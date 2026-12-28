/* Mon bureau : messages, to do, agenda et diapos dans votre compte Google.
   Seules doGet, api et tacheHoraire sont appelables de l'extérieur (le "_" final rend les autres privées). */

function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('Mon bureau')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* Point d'entrée unique de la page. */
function api(nom, json) {
  var actions = {
    charger: charger_, messages: messages_, envoyer: envoyer_, masquer: masquer_,
    agenda: agenda_, calendriers: calendriers_, choisirCalendriers: choisirCalendriers_,
    enregistrer: enregistrer_, supprimer: supprimer_, signature: signature_,
    chercherFichiers: chercherFichiers_, enregistrerFamille: enregistrerFamille_,
    supprimerFamille: supprimerFamille_, verifierDiapos: verifierDiapos_,
    appliquer: appliquer_, ignorerProposition: ignorerProposition_
  };
  if (!Object.prototype.hasOwnProperty.call(actions, nom)) throw new Error('Action inconnue');
  return JSON.stringify(actions[nom].apply(null, JSON.parse(json || '[]')) || {});
}

/* Lancée toutes les heures par Google, même page fermée. */
function tacheHoraire() {
  avecDonnees_(function (d) { synchroniser_(d); });
  verifierDiapos_();
}

/* ---------- Données (deux fichiers JSON dans votre Drive) ---------- */

var FICHIERS = { donnees: 'Mon bureau - données (ne pas supprimer).json', diapos: 'Mon bureau - état des diapos (ne pas supprimer).json' };

function fichier_(cle, initial) {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty(cle);
  if (id) return DriveApp.getFileById(id);
  var f = DriveApp.createFile(FICHIERS[cle], JSON.stringify(initial()), 'application/json');
  props.setProperty(cle, f.getId());
  return f;
}
function lire_(cle, initial) {
  return JSON.parse(fichier_(cle, initial).getBlob().getDataAsString('UTF-8'));
}
function ecrire_(cle, contenu) {
  fichier_(cle, function () { return {}; }).setContent(JSON.stringify(contenu));
}
function avecDonnees_(fn) {
  var verrou = LockService.getScriptLock();
  if (!verrou.tryLock(60000)) throw new Error('Une mise à jour est déjà en cours. Réessayez dans une minute.');
  try {
    var d = lire_('donnees', donneesInitiales_);
    var avant = JSON.stringify(d);
    var r = fn(d);
    if (JSON.stringify(d) !== avant) ecrire_('donnees', d);
    return r;
  } finally {
    verrou.releaseLock();
  }
}
function id_() { return Utilities.getUuid().slice(0, 13); }

function donneesInitiales_() {
  function t(texte, jours) { return { id: id_(), texte: texte, jours: jours }; }
  return {
    signature: '', calendriers: [], faits: {}, masques: {}, derniereSynchro: 0,
    todos: [], familles: [], propositions: [],
    modeles: [
      { id: id_(), nom: 'Demande d’intervention', mots: 'intervention, intervenir, formation, disponibilité, disponible', corps: 'Bonjour {prenom},\n\nMerci pour votre message et votre intérêt.\n\nJe propose plusieurs formats, d’une version courte de 2 h à une journée complète. Pour vous orienter vers le plus adapté, pourriez-vous me préciser le public, le nombre de participants et les dates envisagées ?\n\nVous trouverez en pièce jointe une présentation de mes interventions.\n\nBien à vous,', pieces: [] },
      { id: id_(), nom: 'Demande de devis', mots: 'devis, tarif, tarifs, prix, coût, budget', corps: 'Bonjour {prenom},\n\nMerci pour votre demande. Vous trouverez mes tarifs en pièce jointe.\n\nDès que vous me confirmez le format, la date et le lieu, je vous envoie un devis définitif.\n\nBien à vous,', pieces: [] },
      { id: id_(), nom: 'Confirmation et logistique', mots: 'confirmer, confirmons, confirmation, confirmé, salle, matériel', corps: 'Bonjour {prenom},\n\nC’est bien noté, merci pour votre confirmation.\n\nPour le jour J, j’aurai besoin d’un vidéoprojecteur, d’une prise et d’un accès à la salle 30 minutes avant. Pouvez-vous me donner l’adresse exacte et le numéro d’un contact sur place ?\n\nBien à vous,', pieces: [] },
      { id: id_(), nom: 'Envoi du support', mots: 'support, supports, diapos, diaporama, présentation, powerpoint', corps: 'Bonjour {prenom},\n\nMerci pour votre accueil. Vous trouverez le support en pièce jointe.\n\nJe reste disponible si vous avez des questions.\n\nBien à vous,', pieces: [] }
    ],
    routines: [
      { id: id_(), nom: 'Formation journée', mots: 'formation journée, journée de formation', actif: true, avant: [t('Confirmer la salle et le matériel', 7), t('Imprimer les feuilles d’émargement', 2)], apres: [t('Envoyer le support aux participants', 1), t('Envoyer la facture', 2), t('Lire les questionnaires de satisfaction', 5)] },
      { id: id_(), nom: 'Version courte 2 h', mots: 'version courte, intervention 2h, atelier 2h', actif: true, avant: [t('Vérifier l’adresse et le contact sur place', 3)], apres: [t('Envoyer le support', 1), t('Envoyer la facture', 2)] },
      { id: id_(), nom: 'Lycée', mots: 'lycée', actif: true, avant: [t('Appeler l’enseignant référent', 5)], apres: [t('Envoyer le bilan à l’établissement', 2), t('Envoyer la facture', 2)] }
    ]
  };
}

function charger_() {
  var automatique = true;
  try { activerAutomatisation_(); } catch (e) { automatique = false; }
  return avecDonnees_(function (d) {
    return { todos: d.todos, modeles: d.modeles, routines: d.routines, familles: d.familles, propositions: d.propositions, signature: d.signature, automatique: automatique };
  });
}
function activerAutomatisation_() {
  var existe = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'tacheHoraire'; });
  if (!existe) ScriptApp.newTrigger('tacheHoraire').timeBased().everyHours(1).create();
}

function listeAutorisee_(d, type) {
  if (['todos', 'modeles', 'routines'].indexOf(type) < 0) throw new Error('Liste inconnue');
  return d[type];
}
function enregistrer_(type, objet) {
  return avecDonnees_(function (d) {
    var liste = listeAutorisee_(d, type);
    if (!objet.id) objet.id = id_();
    if (type === 'routines') ['avant', 'apres'].forEach(function (p) {
      objet[p] = (objet[p] || []).filter(function (t) { return t.texte; });
      objet[p].forEach(function (t) { if (!t.id) t.id = id_(); });
    });
    var i = liste.findIndex(function (x) { return x.id === objet.id; });
    if (i < 0) liste.push(objet); else liste[i] = objet;
    return objet;
  });
}
function supprimer_(type, id) {
  return avecDonnees_(function (d) {
    var liste = listeAutorisee_(d, type);
    var i = liste.findIndex(function (x) { return x.id === id; });
    if (i >= 0) liste.splice(i, 1);
  });
}
function signature_(texte) { return avecDonnees_(function (d) { d.signature = String(texte || ''); }); }

/* ---------- Outils de texte ---------- */

function norme_(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();
}
function mots_(s) { return String(s || '').split(',').map(norme_).filter(String); }
/* Cherche une expression entière : "cout" ne doit pas se déclencher sur "ecouter". */
function contient_(texteNorme, expression) {
  var e = expression.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp('(^|[^a-z0-9])' + e + '(?=$|[^a-z0-9])').test(texteNorme);
}

/* ---------- Messages ---------- */

function mesAdresses_() {
  return [Session.getEffectiveUser().getEmail()].concat(GmailApp.getAliases()).map(function (a) { return a.toLowerCase(); }).filter(String);
}
function adresse_(de) {
  var m = String(de).match(/<([^>]+)>/);
  return (m ? m[1] : String(de)).trim().toLowerCase();
}
function nomAffiche_(de) {
  var m = String(de).match(/^\s*"?([^"<]*?)"?\s*</);
  return m && m[1] && m[1].indexOf('@') < 0 ? m[1].trim() : '';
}
function prenom_(nom) {
  var p = nom.replace(/^(M\.|Mme|Mr|Mlle|Dr)\s+/i, '').split(/\s+/).filter(String);
  if (p.length < 2) return '';
  var mixte = p.filter(function (x) { return x !== x.toUpperCase(); });
  return (mixte[0] || p[0]).replace(/,$/, '');
}
function sansCitation_(s) {
  return String(s || '').replace(/\r/g, '')
    .split(/\n\s*(?:Le [^\n][\s\S]{5,200}?a écrit\s*:|On [^\n][\s\S]{5,200}?wrote:|-{2,} ?Message (?:d'origine|original)|_{10,})/)[0]
    .replace(/^>.*$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
}
function suggestion_(modeles, objet, corps) {
  var o = norme_(objet), c = norme_(corps), meilleur = null, max = 0;
  modeles.forEach(function (m) {
    var score = 0;
    mots_(m.mots).forEach(function (mot) { score += (contient_(o, mot) ? 2 : 0) + (contient_(c, mot) ? 1 : 0); });
    if (score > max) { max = score; meilleur = m.id; }
  });
  return meilleur;
}
function dernierRecu_(fil) {
  var l = fil.filter(function (m) { return !m.isDraft(); });
  return l[l.length - 1];
}

function messages_() {
  var d = avecDonnees_(function (x) { return x; });
  var fils = GmailApp.search('in:inbox newer_than:21d -category:promotions -category:social', 0, 30);
  var moi = mesAdresses_();
  var liste = [];
  (fils.length ? GmailApp.getMessagesForThreads(fils) : []).forEach(function (fil) {
    var m = dernierRecu_(fil);
    if (!m || d.masques[m.getId()]) return;
    var de = m.getFrom(), adr = adresse_(de);
    if (moi.indexOf(adr) >= 0) return;
    if (/no-?_?reply|ne-?pas-?repondre|notification|newsletter|mailer-daemon/.test(adr)) return;
    var corps = sansCitation_(m.getPlainBody());
    var nom = nomAffiche_(de);
    liste.push({
      id: m.getId(), nom: nom || adr, prenom: prenom_(nom), a: adresse_(m.getReplyTo() || de),
      objet: m.getSubject() || '(sans objet)', date: m.getDate().getTime(), nonLu: m.isUnread(),
      corps: corps.slice(0, 8000), modele: suggestion_(d.modeles, m.getSubject(), corps)
    });
  });
  return { messages: liste };
}

function envoyer_(idMessage, texte, pieces) {
  if (!String(texte || '').trim()) throw new Error('Le message est vide.');
  var verrou = LockService.getScriptLock();
  if (!verrou.tryLock(60000)) throw new Error('Une mise à jour est en cours. Réessayez dans une minute.');
  try {
    var message = GmailApp.getMessageById(idMessage);
    var dernier = dernierRecu_(message.getThread().getMessages());
    if (dernier.getId() !== idMessage) {
      throw new Error(mesAdresses_().indexOf(adresse_(dernier.getFrom())) >= 0
        ? 'Vous avez déjà répondu à ce message.'
        : 'Un nouveau message est arrivé dans cette conversation. Actualisez avant de répondre.');
    }
    var total = 0;
    var jointes = (pieces || []).map(function (p) {
      var blob;
      /* Un Google Doc ou Slides est automatiquement joint en PDF. */
      try { blob = DriveApp.getFileById(p.id).getBlob(); } catch (e) { throw new Error('Pièce jointe introuvable : ' + p.nom + '. Le message n’est pas parti.'); }
      total += blob.getBytes().length;
      return blob;
    });
    if (total > 18 * 1024 * 1024) throw new Error('Les pièces jointes dépassent 18 Mo. Le message n’est pas parti.');
    var html = texte.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');
    message.reply(texte, { htmlBody: html, attachments: jointes });
    try { message.markRead(); } catch (e) { /* le message est parti : ne pas annoncer d'échec */ }
  } finally {
    verrou.releaseLock();
  }
}
function masquer_(idMessage, masque) {
  return avecDonnees_(function (d) {
    if (masque) d.masques[idMessage] = Date.now(); else delete d.masques[idMessage];
    Object.keys(d.masques).forEach(function (k) { if (d.masques[k] < Date.now() - 40 * JOUR) delete d.masques[k]; });
  });
}

/* ---------- Agenda ---------- */

var JOUR = 86400000;

function calendriers_() {
  var choisis = avecDonnees_(function (d) { return d.calendriers; });
  var principal = CalendarApp.getDefaultCalendar().getId();
  return {
    calendriers: CalendarApp.getAllCalendars().map(function (c) {
      return { id: c.getId(), nom: c.getName(), choisi: choisis.length ? choisis.indexOf(c.getId()) >= 0 : c.getId() === principal };
    })
  };
}
function choisirCalendriers_(ids) { return avecDonnees_(function (d) { d.calendriers = ids; }); }

function routinePour_(routines, titre) {
  var t = norme_(titre), trouve = null, longueur = 0;
  routines.forEach(function (r) {
    if (r.actif === false) return;
    mots_(r.mots).forEach(function (m) { if (m.length > longueur && contient_(t, m)) { trouve = r; longueur = m.length; } });
  });
  return trouve;
}
function dateDecalee_(date, jours) {
  var x = new Date(date.getTime());
  x.setDate(x.getDate() + jours);
  return Utilities.formatDate(x, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

function synchroniser_(d) {
  var maintenant = Date.now();
  var depuis = Math.max(maintenant - 30 * JOUR, Math.min(maintenant - 2 * JOUR, (d.derniereSynchro || maintenant) - JOUR));
  var jusque = maintenant + 45 * JOUR;
  var cals = d.calendriers.length
    ? d.calendriers.map(function (id) { return CalendarApp.getCalendarById(id); }).filter(Boolean)
    : [CalendarApp.getDefaultCalendar()];
  var vus = {}, lus = {}, evenements = [];

  cals.forEach(function (cal) {
    lus[cal.getId()] = true;
    cal.getEvents(new Date(depuis), new Date(jusque)).forEach(function (ev) {
      if (String(ev.getMyStatus()) === 'NO') return;
      var debut = ev.getStartTime(), fin = ev.getEndTime();
      var base = ev.getId() + (ev.isRecurringEvent() ? '@' + debut.getTime() : '');
      if (vus[base]) return;
      vus[base] = true;
      var titre = ev.getTitle(), r = routinePour_(d.routines, titre);
      evenements.push({ id: base, titre: titre, lieu: ev.getLocation(), debut: debut.getTime(), fin: fin.getTime(), journee: ev.isAllDayEvent(), routine: r ? r.nom : '' });
      if (!r) return;
      function creer(t, phase, echeance) {
        var cle = base + '|' + t.id;
        var existant = d.todos.filter(function (x) { return x.cle === cle; })[0];
        if (existant) {
          if (!existant.fait && existant.echeanceAuto !== echeance) existant.echeance = existant.echeanceAuto = echeance;
          existant.debut = debut.getTime();
          existant.contexte = titre;
        } else if (!d.faits[cle]) {
          d.todos.push({ id: id_(), texte: t.texte, echeance: echeance, echeanceAuto: echeance, fait: false, cle: cle, base: base, phase: phase, contexte: titre, debut: debut.getTime(), cal: cal.getId() });
        }
        d.faits[cle] = debut.getTime();
      }
      if (debut.getTime() > maintenant) r.avant.forEach(function (t) { creer(t, 'avant', dateDecalee_(debut, -t.jours)); });
      if (fin.getTime() <= maintenant) r.apres.forEach(function (t) { creer(t, 'apres', dateDecalee_(fin, t.jours)); });
    });
  });

  /* Intervention annulée : on retire ses préparatifs encore ouverts. */
  d.todos = d.todos.filter(function (x) {
    var annule = x.phase === 'avant' && !x.fait && lus[x.cal] && x.debut > maintenant && x.debut < jusque && !vus[x.base];
    if (annule) delete d.faits[x.cle];
    return !annule;
  });
  Object.keys(d.faits).forEach(function (k) { if (d.faits[k] < maintenant - 120 * JOUR) delete d.faits[k]; });
  d.todos = d.todos.filter(function (x) { return !(x.fait && x.faitLe < maintenant - 90 * JOUR); });
  d.derniereSynchro = maintenant;
  return evenements.filter(function (e) { return e.fin > maintenant - 2 * JOUR; }).sort(function (a, b) { return a.debut - b.debut; });
}
function agenda_() {
  return avecDonnees_(function (d) { var e = synchroniser_(d); return { evenements: e, todos: d.todos }; });
}

/* ---------- Diapos ---------- */

var TYPE_PPTX = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

function chercherFichiers_(texte, diapos) {
  var q = "title contains '" + String(texte || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "' and trashed = false and mimeType != 'application/vnd.google-apps.folder'";
  if (diapos) q += " and mimeType = '" + TYPE_PPTX + "'";
  var it = DriveApp.searchFiles(q), l = [];
  while (it.hasNext() && l.length < 15) { var f = it.next(); l.push({ id: f.getId(), nom: f.getName() }); }
  return { fichiers: l };
}

function decode_(s) {
  return s.replace(/&#x([0-9a-f]+);/gi, function (_, h) { return String.fromCodePoint(parseInt(h, 16)); })
    .replace(/&#(\d+);/g, function (_, n) { return String.fromCodePoint(+n); })
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}
function encode_(s) {
  return s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
var RE_PARA = /<a:p(?:\s[^>]*)?>[\s\S]*?<\/a:p>/g;

/* Un paragraphe = morceaux de texte (a:t) et retours à la ligne (a:br). */
function morceaux_(xml) {
  var re = /<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>|<a:br\s*\/>|<a:br(?:\s[^>]*)?>[\s\S]*?<\/a:br>/g, m, l = [], pos = 0;
  while ((m = re.exec(xml))) {
    var br = m[0].indexOf('<a:br') === 0, t = br ? '\n' : decode_(m[1]);
    l.push({ br: br, t: t, de: pos, debut: m.index, fin: m.index + m[0].length });
    pos += t.length;
  }
  return l;
}
function texte_(xml) { return morceaux_(xml).map(function (m) { return m.t; }).join(''); }

function bornes_(a, b) {
  var p = 0, s = 0, max = Math.min(a.length, b.length);
  while (p < max && a[p] === b[p]) p++;
  while (s < max - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++;
  return { p: p, s: s };
}
/* Remplace le texte en ne touchant que les caractères modifiés : la mise en forme reste. */
function remplacer_(xml, nouveau) {
  var ms = morceaux_(xml), ancien = ms.map(function (m) { return m.t; }).join('');
  if (ancien === nouveau) return xml;
  var b = bornes_(ancien, nouveau), fin = ancien.length - b.s;
  var insere = nouveau.slice(b.p, nouveau.length - b.s).replace(/\n/g, ' ');
  var textes = ms.filter(function (m) { return !m.br; });
  var cible = textes.filter(function (m) { return b.p >= m.de && b.p < m.de + m.t.length; })[0]
    || textes.filter(function (m) { return b.p === m.de + m.t.length; })[0]
    || textes.filter(function (m) { return m.de >= b.p; })[0] || textes[textes.length - 1];
  var res = '', curseur = 0;
  ms.forEach(function (m) {
    var g = Math.max(0, Math.min(m.t.length, b.p - m.de)), d = Math.max(0, Math.min(m.t.length, fin - m.de));
    res += xml.slice(curseur, m.debut);
    if (m.br) { if (d <= g) res += xml.slice(m.debut, m.fin); }
    else res += '<a:t>' + encode_(m.t.slice(0, g) + (m === cible ? insere : '') + m.t.slice(Math.max(g, d))) + '</a:t>';
    curseur = m.fin;
  });
  return res + xml.slice(curseur);
}

function lirePptx_(idFichier) {
  var f = DriveApp.getFileById(idFichier), parts;
  try {
    parts = Utilities.unzip(Utilities.newBlob(f.getBlob().getBytes(), 'application/zip', 'x.zip'));
  } catch (e) { throw new Error('« ' + f.getName() + ' » est illisible : il doit être un .pptx de moins de 50 Mo.'); }
  var par = {};
  parts.forEach(function (p) { par[p.getName()] = p; });
  var pres = par['ppt/presentation.xml'], rels = par['ppt/_rels/presentation.xml.rels'];
  if (!pres || !rels) throw new Error('« ' + f.getName() + ' » n’est pas une présentation PowerPoint.');
  var cibles = {};
  (rels.getDataAsString('UTF-8').match(/<Relationship\s[^>]*>/g) || []).forEach(function (r) {
    cibles[r.match(/\sId="([^"]+)"/)[1]] = r.match(/\sTarget="([^"]+)"/)[1].replace(/^\/?(ppt\/)?/, 'ppt/');
  });
  var paras = [];
  (pres.getDataAsString('UTF-8').match(/<p:sldId\s[^>]*>/g) || []).forEach(function (s, n) {
    var chemin = cibles[s.match(/r:id="([^"]+)"/)[1]];
    if (!par[chemin]) return;
    (par[chemin].getDataAsString('UTF-8').match(RE_PARA) || []).forEach(function (x, i) {
      if (x.indexOf('<a:fld') >= 0) return;
      var t = texte_(x);
      if (t.trim()) paras.push({ s: n + 1, chemin: chemin, i: i, t: t });
    });
  });
  return { fichier: f, parts: parts, paras: paras, maj: f.getLastUpdated().getTime() };
}
function etat_(p) { return { maj: p.maj, p: p.paras.map(function (x) { return [x.s, x.t]; }) }; }

function ressemblance_(a, b) {
  a = norme_(a); b = norme_(b);
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  var n = {}, commun = 0, i, k;
  for (i = 0; i < a.length - 1; i++) { k = a.substr(i, 2); n[k] = (n[k] || 0) + 1; }
  for (i = 0; i < b.length - 1; i++) { k = b.substr(i, 2); if (n[k] > 0) { n[k]--; commun++; } }
  return 2 * commun / (a.length + b.length - 2);
}

/* Compare deux états [[diapo, texte]] : modifications, ajouts, retraits. */
function differences_(a, b) {
  var p = 0, q = 0, i, j;
  while (p < a.length && p < b.length && a[p][1] === b[p][1]) p++;
  while (q < Math.min(a.length, b.length) - p && a[a.length - 1 - q][1] === b[b.length - 1 - q][1]) q++;
  var A = a.slice(p, a.length - q), B = b.slice(p, b.length - q), L = [];
  for (i = A.length; i >= 0; i--) {
    L[i] = new Uint16Array(B.length + 1);
    if (i < A.length) for (j = B.length - 1; j >= 0; j--) L[i][j] = A[i][1] === B[j][1] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  }
  var modifs = [], ajouts = [], retraits = [], r = [], n = [];
  function vider() {
    var seul = r.length === 1 && n.length === 1;
    r.forEach(function (x) {
      var k = -1, max = seul ? -1 : 0.4;
      n.forEach(function (y, idx) { var s = ressemblance_(x[1], y[1]); if (s > max) { max = s; k = idx; } });
      if (k < 0) retraits.push(x); else modifs.push({ s: n[k][0], ancien: x[1], nouveau: n.splice(k, 1)[0][1] });
    });
    ajouts = ajouts.concat(n); r = []; n = [];
  }
  i = j = 0;
  while (i < A.length || j < B.length) {
    if (i < A.length && j < B.length && A[i][1] === B[j][1]) { vider(); i++; j++; }
    else if (j >= B.length || (i < A.length && L[i + 1][j] >= L[i][j + 1])) r.push(A[i++]);
    else n.push(B[j++]);
  }
  vider();
  /* Un texte seulement déplacé n'est ni un ajout ni un retrait. */
  ajouts = ajouts.filter(function (x) {
    var k = retraits.findIndex(function (y) { return y[1] === x[1]; });
    if (k >= 0) retraits.splice(k, 1);
    return k < 0;
  });
  return { modifs: modifs, ajouts: ajouts, retraits: retraits };
}

/* Sur une phrase adaptée à un autre public, ne change que les mots modifiés. */
function transposer_(texte, ancien, nouveau) {
  if (texte === ancien) return nouveau;
  var b = bornes_(ancien, nouveau), g = b.p, d = b.s;
  while (g > 0 && /\S/.test(ancien[g - 1])) g--;
  while (d > 0 && /\S/.test(ancien[ancien.length - d])) d--;
  var mot = ancien.slice(g, ancien.length - d), par = nouveau.slice(g, nouveau.length - d);
  if (mot.trim() && texte.split(mot).length === 2) return texte.split(mot).join(par);
  return nouveau;
}

function verifierFamille_(d, base, fam) {
  var changes = [], etats = {};
  fam.membres.forEach(function (m) {
    var maj = DriveApp.getFileById(m.id).getLastUpdated().getTime();
    if (base[m.id] && base[m.id].maj === maj) return;
    etats[m.id] = lirePptx_(m.id);
    if (base[m.id]) changes.push({ m: m, diff: differences_(base[m.id].p, etat_(etats[m.id]).p) });
  });
  changes.forEach(function (c) {
    if (!c.diff.modifs.length && !c.diff.ajouts.length && !c.diff.retraits.length) return;
    var prop = d.propositions.filter(function (x) { return x.famille === fam.id && x.source === c.m.id; })[0];
    if (!prop) { prop = { id: id_(), famille: fam.id, source: c.m.id, modifs: [], ajouts: [], retraits: [] }; d.propositions.push(prop); }
    c.diff.modifs.forEach(function (ch) {
      /* Même phrase retouchée deux fois : on garde une seule proposition. */
      var deja = prop.modifs.filter(function (x) { return x.nouveau === ch.ancien; })[0];
      if (deja) {
        deja.nouveau = ch.nouveau;
        deja.cibles.forEach(function (k) { k.apres = transposer_(k.avant, deja.ancien, deja.nouveau); });
        return;
      }
      var cibles = [];
      fam.membres.forEach(function (m) {
        if (m.id === c.m.id) return;
        if (!etats[m.id]) etats[m.id] = lirePptx_(m.id);
        var ps = etats[m.id].paras;
        var l = ps.filter(function (x) { return norme_(x.t) === norme_(ch.ancien); }), exact = l.length > 0;
        if (!exact) {
          l = ps.map(function (x) { return { x: x, r: ressemblance_(x.t, ch.ancien) }; })
            .filter(function (y) { return y.r >= 0.7 && norme_(y.x.t) !== norme_(ch.nouveau); })
            .sort(function (y, z) { return z.r - y.r; }).slice(0, 1).map(function (y) { return y.x; });
        }
        l.forEach(function (x) {
          cibles.push({ id: id_(), fichier: m.id, s: x.s, chemin: x.chemin, i: x.i, avant: x.t, apres: transposer_(x.t, ch.ancien, ch.nouveau), exact: exact, coche: exact && l.length === 1 });
        });
      });
      if (cibles.length) prop.modifs.push({ id: id_(), s: ch.s, ancien: ch.ancien, nouveau: ch.nouveau, cibles: cibles });
    });
    prop.modifs = prop.modifs.filter(function (x) { return x.ancien !== x.nouveau; });
    prop.ajouts = prop.ajouts.concat(c.diff.ajouts);
    prop.retraits = prop.retraits.concat(c.diff.retraits);
  });
  d.propositions = d.propositions.filter(function (x) { return x.modifs.length || x.ajouts.length || x.retraits.length; });
  Object.keys(etats).forEach(function (k) { base[k] = etat_(etats[k]); });
}

function verifierDiapos_() {
  return avecDonnees_(function (d) {
    var base = lire_('diapos', function () { return {}; }), avant = JSON.stringify(base), erreurs = [];
    d.familles.forEach(function (f) { try { verifierFamille_(d, base, f); } catch (e) { erreurs.push(f.nom + ' : ' + e.message); } });
    if (JSON.stringify(base) !== avant) ecrire_('diapos', base);
    return { propositions: d.propositions, erreurs: erreurs };
  });
}
function enregistrerFamille_(fam) {
  return avecDonnees_(function (d) {
    if (!fam.id) fam.id = id_();
    var base = lire_('diapos', function () { return {}; });
    fam.membres.forEach(function (m) { if (!base[m.id]) base[m.id] = etat_(lirePptx_(m.id)); });
    var i = d.familles.findIndex(function (x) { return x.id === fam.id; });
    if (i < 0) d.familles.push(fam); else d.familles[i] = fam;
    var ids = fam.membres.map(function (m) { return m.id; });
    d.propositions = d.propositions.filter(function (p) { return p.famille !== fam.id || ids.indexOf(p.source) >= 0; });
    d.propositions.forEach(function (p) {
      if (p.famille === fam.id) p.modifs.forEach(function (m) { m.cibles = m.cibles.filter(function (c) { return ids.indexOf(c.fichier) >= 0; }); });
    });
    ecrire_('diapos', base);
    return { familles: d.familles, propositions: d.propositions };
  });
}
function supprimerFamille_(id) {
  return avecDonnees_(function (d) {
    d.familles = d.familles.filter(function (f) { return f.id !== id; });
    d.propositions = d.propositions.filter(function (p) { return p.famille !== id; });
    var utiles = {}, base = lire_('diapos', function () { return {}; });
    d.familles.forEach(function (f) { f.membres.forEach(function (m) { utiles[m.id] = true; }); });
    Object.keys(base).forEach(function (k) { if (!utiles[k]) delete base[k]; });
    ecrire_('diapos', base);
    return { familles: d.familles, propositions: d.propositions };
  });
}
function ignorerProposition_(id) {
  return avecDonnees_(function (d) {
    d.propositions = d.propositions.filter(function (p) { return p.id !== id; });
    return { propositions: d.propositions };
  });
}

function dossierSauvegardes_() {
  var nom = 'Mon bureau - sauvegardes des diapos', it = DriveApp.getFoldersByName(nom);
  return it.hasNext() ? it.next() : DriveApp.createFolder(nom);
}

/* choix = [{id, apres}] : seulement les remplacements cochés. */
function appliquer_(idProp, choix) {
  if (typeof Drive === 'undefined') throw new Error('Il manque le service « Drive API » : ajoutez-le dans l’éditeur Apps Script (étape 3 du guide).');
  return avecDonnees_(function (d) {
    var prop = d.propositions.filter(function (p) { return p.id === idProp; })[0];
    if (!prop) throw new Error('Cette proposition a déjà été traitée. Actualisez la page.');
    var fam = d.familles.filter(function (f) { return f.id === prop.famille; })[0];
    var base = lire_('diapos', function () { return {}; });
    /* Mémorise d'abord les retouches faites entre-temps dans les autres versions. */
    verifierFamille_(d, base, fam);
    var voulu = {}, parFichier = {}, echecs = [], faits = 0;
    choix.forEach(function (c) { voulu[c.id] = c.apres; });
    prop.modifs.forEach(function (m) {
      m.cibles.forEach(function (c) { if (c.id in voulu) (parFichier[c.fichier] = parFichier[c.fichier] || []).push(c); });
    });
    Object.keys(parFichier).forEach(function (idF) {
      var nom = (fam.membres.filter(function (m) { return m.id === idF; })[0] || {}).nom || 'Fichier';
      try {
        var p = lirePptx_(idF), xmls = {}, n = 0, rates = [];
        parFichier[idF].forEach(function (c) {
          var ici = p.paras.filter(function (x) { return x.chemin === c.chemin && x.i === c.i && x.t === c.avant; })[0];
          if (!ici) {
            var ailleurs = p.paras.filter(function (x) { return x.t === c.avant; });
            if (ailleurs.length === 1) ici = ailleurs[0];
          }
          if (!ici) { rates.push(nom + ', diapo ' + c.s + ' : le texte a changé entre-temps.'); return; }
          (xmls[ici.chemin] = xmls[ici.chemin] || {})[ici.i] = voulu[c.id];
          n++;
        });
        if (n) {
          var parts = p.parts.filter(function (x) { return !/\/$/.test(x.getName()); }).map(function (x) {
            var ch = xmls[x.getName()];
            if (!ch) return x;
            var i = -1;
            var xml = x.getDataAsString('UTF-8').replace(RE_PARA, function (para) { i++; return i in ch ? remplacer_(para, ch[i]) : para; });
            return Utilities.newBlob(xml, 'application/xml', x.getName());
          });
          var titre = p.fichier.getName();
          p.fichier.makeCopy(Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH-mm') + ' ' + titre, dossierSauvegardes_());
          Drive.Files.update({}, idF, Utilities.newBlob(Utilities.zip(parts, titre).getBytes(), TYPE_PPTX, titre));
          base[idF] = etat_(lirePptx_(idF));
        }
        faits += n;
        echecs = echecs.concat(rates);
      } catch (e) { echecs.push(nom + ' : ' + e.message); }
    });
    ecrire_('diapos', base);
    if (!echecs.length) d.propositions = d.propositions.filter(function (p) { return p.id !== idProp; });
    else prop.modifs.forEach(function (m) {
      /* En cas d'échec partiel, on laisse affiché ce qui n'est pas appliqué. */
      m.cibles = m.cibles.filter(function (c) { return !(c.id in voulu) || !(base[c.fichier] || { p: [] }).p.some(function (x) { return x[1] === voulu[c.id]; }); });
    });
    prop.modifs = prop.modifs.filter(function (m) { return m.cibles.length; });
    return { propositions: d.propositions, faits: faits, echecs: echecs };
  });
}
