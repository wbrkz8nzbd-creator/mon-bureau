const fs=require('fs'),vm=require('vm'),assert=require('assert'),cp=require('child_process');
globalThis.fflate=require('fflate');
vm.runInThisContext(fs.readFileSync('../site/demo.js','utf8'));vm.runInThisContext(fs.readFileSync('../app/Code.gs','utf8'));
const A=(n,...a)=>JSON.parse(api(n,JSON.stringify(a)));
A('charger');
// agenda
let r=A('agenda');const nb=r.todos.length;console.log(r.todos.map(t=>t.phase+' '+t.echeance+' '+t.texte+' / '+t.contexte));
assert.equal(A('agenda').todos.length,nb,'pas de doublon');
A('supprimer','todos',r.todos[0].id);assert.equal(A('agenda').todos.length,nb-1,'supprimée reste supprimée');
const ly=DEMO.evs[1];ly.d+=3*86400000;let t=A('agenda').todos.find(x=>x.contexte.startsWith('Lycée'));assert(t.echeance!==r.todos.find(x=>x.id===t.id).echeance,'suit le déplacement');
ly.d=Date.now()-3*3600000;t=A('agenda').todos.filter(x=>x.contexte.startsWith('Lycée'));assert.equal(t.length,3,'après ajoutées');
DEMO.evs.splice(4,1);assert(!A('agenda').todos.some(x=>/centre social/.test(x.contexte)),'annulation');
// mails
let m=A('messages').messages;console.log(m.map(x=>[x.nom,x.prenom,x.modele]));assert.equal(m[2].prenom,'Sophie');assert.equal(m[3].modele,null);
A('envoyer',m[0].id,'a <b>\nc',[]);assert(DEMO.envoyes[0].o.htmlBody==='a &lt;b&gt;<br>c');
assert.throws(()=>A('envoyer',m[0].id,'x',[]),/déjà répondu/);assert.throws(()=>A('envoyer',m[1].id,'x',[{id:'zz',nom:'q'}]),/introuvable/);assert.equal(DEMO.envoyes.length,1);
assert.throws(()=>A('constructor'),/inconnue/);
// vrais pptx
cp.execSync('python3 pptx_test.py make');const T=TYPE_PPTX,rd=f=>new Uint8Array(fs.readFileSync(f));
const a=DEMO.fichier('a.pptx',rd('/tmp/a0.pptx'),T),b=DEMO.fichier('b.pptx',rd('/tmp/b0.pptx'),T);
A('enregistrerFamille',{nom:'F',membres:[{id:a.getId(),nom:'A'},{id:b.getId(),nom:'B'}]});
assert.equal(A('verifierDiapos').propositions.length,0);
a.poser(DEMO.blob(rd('/tmp/a1.pptx')));let v=A('verifierDiapos');assert.deepEqual(v.erreurs,[]);console.log(JSON.stringify(v.propositions,null,1));
const P=v.propositions[0];
let z=A('appliquer',P.id,P.modifs.flatMap(x=>x.cibles).map(c=>({id:c.id,apres:c.apres})));console.log(z);assert.deepEqual(z.echecs,[]);
fs.writeFileSync('/tmp/b1.pptx',b.getBlob().getBytes());const out=cp.execSync('python3 pptx_test.py read')+'';console.log(out);
assert(/alpha <delta> gamma/.test(out)&&/\('150 euros', True\)/.test(out));
assert.equal(A('verifierDiapos').propositions.length,0,'pas d’écho');
// démo
DEMO.semer();v=A('verifierDiapos');console.log(JSON.stringify(v.propositions[0],null,1));
console.log('OK');
