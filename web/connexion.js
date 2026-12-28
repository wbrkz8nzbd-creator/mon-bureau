/* Connexion Google, puis passage des demandes de la page au moteur. */
{
const DROITS = 'https://www.googleapis.com/auth/gmail.modify https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/drive';
const lire = (s, k) => { try { return s.getItem(k) || ''; } catch { return ''; } };
const poser = (s, k, v) => { try { v ? s.setItem(k, v) : s.removeItem(k); } catch { /* stockage bloqué */ } };
let session = null, attente = null, resoudre = null, client = null, clientId = '';
try { session = JSON.parse(lire(sessionStorage, 'mb-session') || 'null'); } catch { /* session illisible */ }
const valide = () => session && session.fin > Date.now() + 120000;
const idClient = () => ID_CLIENT || lire(localStorage, 'mb-client');

const porte = document.createElement('div');
porte.id = 'porte';
porte.innerHTML = `<div><h2>Mon bureau</h2><p id="p-texte"></p>
<form id="p-id"><label for="p-champ">Identifiant client Google</label><input id="p-champ" placeholder="….apps.googleusercontent.com" autocomplete="off" required><button class="p">Enregistrer</button></form>
<button class="p" id="p-go">Se connecter avec Google</button><p class="erreur" id="p-err" role="alert"></p>
<p class="sub"><a href="guide.html">Guide de mise en route</a> · <a href="demo.html">Voir la démo</a></p></div>`;
porte.hidden = !!valide(); /* déjà connecté : ne pas recouvrir le site */
document.body.append(porte);
const el = i => document.getElementById(i);

function afficher() {
  const ok = !!idClient();
  porte.hidden = false;
  el('p-id').hidden = ok; el('p-go').hidden = !ok;
  el('p-texte').textContent = !ok ? 'Première visite : collez l’identifiant créé avec le guide.' : session ? 'Votre session Google a expiré. Reconnectez-vous : rien de ce que vous avez écrit n’est perdu.' : 'Connectez-vous avec votre compte Google professionnel.';
}
function pret() {
  if (valide()) return Promise.resolve();
  if (!attente) { attente = new Promise(r => resoudre = r); afficher(); }
  return attente;
}
el('p-id').addEventListener('submit', e => {
  e.preventDefault(); e.stopPropagation();
  const v = el('p-champ').value.trim();
  if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(v)) { el('p-err').textContent = 'L’identifiant doit se terminer par .apps.googleusercontent.com'; return; }
  el('p-err').textContent = ''; poser(localStorage, 'mb-client', v); afficher();
});
el('p-go').addEventListener('click', () => {
  const oauth = window.google && google.accounts && google.accounts.oauth2;
  if (!oauth) { el('p-err').textContent = 'La connexion Google ne s’est pas chargée. Rechargez la page ou désactivez votre bloqueur.'; return; }
  el('p-err').textContent = '';
  if (!client || clientId !== idClient()) {
    clientId = idClient();
    client = oauth.initTokenClient({
      client_id: clientId, scope: DROITS,
      callback: r => {
        if (r.error) { el('p-err').textContent = 'Connexion refusée : ' + (r.error_description || r.error); return; }
        if (!oauth.hasGrantedAllScopes(r, ...DROITS.split(' '))) { el('p-err').textContent = 'Il manque une autorisation : cochez toutes les cases (Gmail, Agenda, Drive).'; return; }
        session = {jeton: r.access_token, fin: Date.now() + r.expires_in * 1000};
        poser(sessionStorage, 'mb-session', JSON.stringify(session));
        porte.hidden = true; el('b-sortir').hidden = false;
        const f = resoudre; attente = resoudre = null; if (f) f();
      },
      error_callback: e => { el('p-err').textContent = e.type === 'popup_failed_to_open' ? 'Votre navigateur a bloqué la fenêtre Google. Autorisez-la pour ce site.' : 'La fenêtre Google a été fermée avant la fin.'; }
    });
  }
  client.requestAccessToken({prompt: ''});
});

/* Se déconnecter : utile sur un ordinateur partagé ou avec le mauvais compte. */
const sortir = document.createElement('button');
sortir.id = 'b-sortir'; sortir.className = 'n'; sortir.textContent = 'Se déconnecter'; sortir.hidden = !valide();
sortir.onclick = () => {
  const fin = () => { poser(sessionStorage, 'mb-session', ''); location.reload(); };
  const j = session && session.jeton;
  if (j && window.google && google.accounts) { google.accounts.oauth2.revoke(j, fin); setTimeout(fin, 2000); } else fin();
};
document.querySelector('header').append(sortir);

const moteur = new Worker('travailleur.js'), retours = {};
let n = 0;
moteur.onmessage = e => { const r = retours[e.data.n]; delete retours[e.data.n]; e.data.err ? r.ko(new Error(e.data.err)) : r.ok(e.data.r); };
moteur.onerror = () => { for (const k in retours) { retours[k].ko(new Error('Le moteur ne s’est pas chargé. Rechargez la page.')); delete retours[k]; } };
async function appeler(nom, json) {
  await pret();
  const go = () => new Promise((ok, ko) => { retours[++n] = {ok, ko}; moteur.postMessage({n, nom, json, jeton: session.jeton}); });
  try { return await (navigator.locks ? navigator.locks.request('mon-bureau', go) : go()); }
  catch (e) { if (/session Google a expiré/.test(e.message)) { session.fin = 0; pret(); } throw e; }
}
const rendre = (ok, ko) => ({withSuccessHandler: f => rendre(f, ko), withFailureHandler: f => rendre(ok, f), api: (nom, json) => { appeler(nom, json).then(ok, ko); }});
window.PONT = rendre(() => {}, () => {});
}
