/* Le vrai site, face à de fausses API Google. */
const {chromium}=require('playwright'),fs=require('fs'),assert=require('assert'),cp=require('child_process');
(async()=>{cp.execSync('python3 pptx_test.py make');
const srv=require('http').createServer((q,r)=>{const f='../docs'+(q.url==='/'?'/index.html':q.url);fs.existsSync(f)?(r.setHeader('content-type',/js$/.test(f)?'text/javascript':'text/html'),r.end(fs.readFileSync(f))):(r.statusCode=404,r.end())}).listen(8124);
const b=await chromium.launch(),c=await b.newContext({viewport:{width:1300,height:860}}),O='/tmp/claude-0/s/671284488127/scratchpad/';
const F={},inconnus=[],envois=[];let k=0,horloge=Date.now(),expire=false,meta={};
const T='application/vnd.openxmlformats-officedocument.presentationml.presentation';
const add=(name,mimeType,data)=>{const id='d'+(++k);F[id]={id,name,mimeType,data,modifiedTime:new Date(horloge+=1000).toISOString()};return F[id]};
const A=add('journée.pptx',T,fs.readFileSync('/tmp/a0.pptx')),B=add('lycée.pptx',T,fs.readFileSync('/tmp/b0.pptx'));add('Tarifs été.pdf','application/pdf',Buffer.from('pdf'));
const vue=f=>({id:f.id,name:f.name,mimeType:f.mimeType,modifiedTime:f.modifiedTime});
const b64=s=>Buffer.from(s).toString('base64url');
const msg={id:'m1',threadId:'t1',labelIds:['UNREAD','INBOX'],internalDate:String(Date.now()-3600000),payload:{mimeType:'multipart/alternative',headers:[{name:'From',value:'Zoé Martin <zoe@exemple.fr>'},{name:'Subject',value:'Tarifs et été'},{name:'Message-ID',value:'<abc@x>'}],parts:[{mimeType:'text/html',body:{data:b64('<p>Bonjour,</p><p>Quel est votre tarif&nbsp;?</p>')}}]}};
const jour=n=>new Date(Date.now()+n*86400000).toISOString();
const evs=[{id:'e1',status:'confirmed',summary:'Formation journée X',start:{dateTime:jour(-.5)},end:{dateTime:jour(-.2)}},{id:'e2',summary:'Lycée Y',start:{date:jour(9).slice(0,10)},end:{date:jour(10).slice(0,10)}},{id:'e3',summary:'Lycée refusé',start:{dateTime:jour(3)},end:{dateTime:jour(3.1)},attendees:[{self:true,responseStatus:'declined'}]}];
await c.route(/googleapis\.com/,async r=>{const q=r.request(),u=new URL(q.url()),p=u.pathname,m=q.method();
 const H={'access-control-allow-origin':'*','access-control-allow-headers':'*, authorization, content-type','access-control-allow-methods':'*','access-control-expose-headers':'Location'};
 const J=(o,s=200,h={})=>r.fulfill({status:s,headers:{...H,...h},contentType:'application/json',body:JSON.stringify(o)});
 if(u.hostname.startsWith('fonts'))return r.continue();if(m==='OPTIONS')return r.fulfill({status:204,headers:H});
 if(expire)return J({error:{message:'x'}},401);
 if(!p.includes('/session/'))assert.equal(q.headers().authorization,'Bearer JETON');
 let x;
 if(p.endsWith('/profile'))return J({emailAddress:'moi@pro.fr'});
 if(p.endsWith('/settings/sendAs'))return J({sendAs:[{sendAsEmail:'moi@pro.fr',displayName:'Éva Test',isDefault:true}]});
 if(p.endsWith('/threads'))return J({threads:[{id:'t1'}]});
 if(p.endsWith('/threads/t1'))return J({messages:[msg]});
 if(p.endsWith('/messages/m1'))return J(msg);
 if(p.endsWith('/messages/m1/modify'))return J({});
 if(p.endsWith('/messages/send')){envois.push(q.postData());return J({id:'z'})}
 if(p.endsWith('/calendarList'))return J({items:[{id:'moi@pro.fr',summary:'Pro',primary:true}]});
 if(p.endsWith('/events'))return J({items:evs});
 if(x=p.match(/\/session\/(\w+)/)){const f=F[x[1]];f.data=q.postDataBuffer();f.modifiedTime=new Date(horloge+=1000).toISOString();return J(vue(f))}
 if(x=p.match(/upload\/drive\/v3\/files(?:\/(\w+))?$/)){const f=x[1]?F[x[1]]:add(q.postDataJSON().name,q.postDataJSON().mimeType);return J({},200,{Location:'https://www.googleapis.com/session/'+f.id})}
 if(x=p.match(/drive\/v3\/files\/(\w+)\/copy$/)){const f=F[x[1]];return J(vue(add(q.postDataJSON().name,f.mimeType,f.data)))}
 if(x=p.match(/drive\/v3\/files\/(\w+)$/)){const f=F[x[1]];if(!f)return J({},404);return u.searchParams.get('alt')?r.fulfill({headers:H,body:Buffer.from(f.data)}):J(vue(f))}
 if(p.endsWith('/drive/v3/files')&&m==='POST')return J(vue(add(q.postDataJSON().name,q.postDataJSON().mimeType)));
 if(p.endsWith('/drive/v3/files')){const s=u.searchParams.get('q'),e=s.match(/name (=|contains) '([^']*)'/);return J({files:Object.values(F).filter(f=>(e[1]==='='?f.name===e[2]:f.name.includes(e[2]))&&(!s.includes('presentationml')||f.mimeType===T)).map(vue)})}
 inconnus.push(m+' '+u);return J({},500)});
await c.route('**/gsi/client',r=>r.fulfill({contentType:'text/javascript',body:"window.google={accounts:{oauth2:{initTokenClient:o=>({requestAccessToken:()=>setTimeout(()=>o.callback({access_token:'JETON',expires_in:3600}),20)}),hasGrantedAllScopes:()=>true,revoke:(j,f)=>f()}}}"}));
const p=await c.newPage();p.setDefaultTimeout(6000);p.on('pageerror',e=>{console.log('ERR',e.message);process.exitCode=1});p.on('console',m=>m.type()==='error'&&!/FAILED|401/.test(m.text())&&console.log('console',m.text()));
try{
await p.goto('http://localhost:8124/');await p.screenshot({path:O+'w1.png'});
await p.fill('#p-champ','123-abc.apps.googleusercontent.com');await p.click('#p-id button');await p.click('#p-go');
await p.locator('.msg',{hasText:'Zoé Martin'}).waitFor();
assert((await p.textContent('.recu')).includes('Quel est votre tarif ?'));assert((await p.inputValue('#reponse')).startsWith('Bonjour Zoé'));
await p.click('#t-todo');await p.locator('.todo',{hasText:'Envoyer la facture'}).waitFor();assert(await p.locator('.todo',{hasText:'Appeler l’enseignant'}).count()===1);
await p.click('#t-messages');await p.click('text=Joindre un fichier');await p.fill('#cherche','Tarifs');await p.locator('#res button').click();
await p.screenshot({path:O+'w2.png'});
await p.click('#b-envoyer');await p.locator('#toast',{hasText:'envoyée'}).waitFor();
assert.equal(envois.length,1);fs.writeFileSync('/tmp/mail.txt',envois[0]);
const py=cp.execSync(`python3 - <<'P'
import email,email.policy
r=email.message_from_string('Content-Type: multipart/related; boundary="'+open('/tmp/mail.txt').read().split()[0][2:]+'"\\n\\n'+open('/tmp/mail.txt').read(),policy=email.policy.default)
a,m=r.iter_parts();m=m.get_content()
print(a.get_payload().strip(),'|',m['subject'],'|',m['from'],'|',m['to'],'|',m['in-reply-to'],'|',m.get_body(('plain',)).get_content()[:12].strip(),'|',[(x.get_filename(),x.get_content()) for x in m.iter_attachments()],m.defects)
P`)+'';console.log(py);assert(/Re: Tarifs et été \| Éva Test <moi@pro.fr> \| zoe@exemple.fr \| <abc@x> \| Bonjour Zoé/.test(py)&&py.includes("b'pdf'")&&envois[0].includes("filename*=UTF-8''Tarifs%20%C3%A9t%C3%A9.pdf"),'mail');
await p.click('#t-diapos');await p.click('text=Nouvelle intervention');await p.fill('#d-nom','Com');for(const q of ['journée','lycée']){await p.fill('#cherche',q);await p.locator('#res button').first().click()}await p.click('#ok');await p.locator('#diapos .pj').first().waitFor();
A.data=fs.readFileSync('/tmp/a1.pptx');A.modifiedTime=new Date(horloge+=1000).toISOString();
await p.click('#b-verifier');await p.click('text=Mettre à jour les versions cochées');await p.locator('#toast',{hasText:'mis à jour'}).waitFor();
fs.writeFileSync('/tmp/b1.pptx',B.data);assert(/\('150 euros', True\)/.test(cp.execSync('python3 pptx_test.py read')+''));assert(Object.values(F).some(f=>/^\d{4}-.* lycée.pptx$/.test(f.name)));
expire=true;await p.click('#b-actualiser');await p.locator('#porte',{hasText:'expiré'}).waitFor();expire=false;await p.click('#p-go');await p.waitForTimeout(500);assert(!await p.isVisible('#porte'));
const n=await p.locator('.todo').count();await p.reload();assert(!await p.isVisible('#porte'),'pas de porte si connecté');await p.click('#t-todo');await p.locator('.todo').first().waitFor();await p.waitForTimeout(1200);assert.equal(await p.locator('.todo').count(),n,'données relues, sans doublon');assert.equal(Object.values(F).filter(f=>/données/.test(f.name)).length,1);
await p.goto('http://localhost:8124/demo.html');await p.locator('.msg').first().waitFor();
await p.goto('http://localhost:8124/guide.html');await p.screenshot({path:O+'w3.png'});
assert.deepEqual(inconnus,[]);console.log('OK web');
}catch(e){console.log(e.message.slice(0,600),inconnus,await p.textContent('#toast').catch(()=>''));await p.screenshot({path:O+'werr.png'});process.exitCode=1}
await b.close();srv.close()})();
