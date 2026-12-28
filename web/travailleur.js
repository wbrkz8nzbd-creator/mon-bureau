importScripts('fflate.js', 'google.js', 'moteur.js');
Object.assign(self, G.services);
/* Une action à la fois, dans l'ordre. */
var file = Promise.resolve();
onmessage = function (e) {
  file = file.then(async function () {
    var m = e.data;
    try {
      jeton = m.jeton;
      if (m.nom === 'messages') await G.precharger();
      postMessage({ n: m.n, r: api(m.nom, m.json) });
    } catch (x) { postMessage({ n: m.n, err: x.message }); }
  });
};
