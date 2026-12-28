#!/bin/sh
# Prépare la démo et les fichiers à copier à partir de app/
cd "$(dirname "$0")" && cp app/Code.gs site/code.js && cp app/Code.gs site/code.txt && cp app/index.html site/page.txt
python3 - <<'P'
s=open('app/index.html').read()
i='<script src="https://cdn.jsdelivr.net/npm/fflate@0.8.2/umd/index.js"></script><script src="code.js"></script><script src="demo.js"></script><script>DEMO.semer();DEMO.brancher();</script>\n'
open('site/demo.html','w').write(s.replace('<script>\n{',i+'<script>\n{',1))
P
# Site GitHub Pages
mkdir -p docs && cp web/*.js docs/ && cp app/Code.gs docs/moteur.js && cp site/demo.js site/demo.html docs/ && cp app/Code.gs docs/code.js && touch docs/.nojekyll
python3 - <<'P'
import re
s=open('app/index.html').read()
csp='''<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/client; style-src 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com/gsi/style; font-src https://fonts.gstatic.com; connect-src 'self' https://*.googleapis.com https://accounts.google.com/gsi/; frame-src https://accounts.google.com/gsi/; worker-src 'self'; img-src 'self' data:; form-action 'none'; base-uri 'none'">\n'''
css='''#porte{position:fixed;inset:0;z-index:8;background:var(--plan);display:grid;place-items:center;padding:16px;overflow:auto}
#porte>div{background:var(--bg);border:1px solid var(--ink);padding:32px;width:min(460px,100%);display:grid;gap:14px}
#porte form{display:grid;gap:8px}#porte .erreur{padding:0}#porte .erreur:empty{display:none}#porte a{color:inherit}
</style>'''
s=s.replace('<title>',csp+'<title>',1).replace('</style>',css,1)
s=s.replace('google.script.run.with','PONT.with',1)
s=s.replace('<script>\n{','<script src="https://accounts.google.com/gsi/client" async></script>\n<script src="config.js"></script><script src="connexion.js"></script>\n<script>\n{',1)
assert 'PONT.with' in s and 'connexion.js' in s
open('docs/index.html','w').write(s)
d=open('docs/demo.html').read().replace('https://cdn.jsdelivr.net/npm/fflate@0.8.2/umd/index.js','fflate.js')
open('docs/demo.html','w').write(d)
g=open('web/guide.html').read()
open('docs/guide.html','w').write(g.replace('/*STYLE*/',re.search('<style>(.*?)</style>',open('site/index.html').read(),re.S)[1]))
P
