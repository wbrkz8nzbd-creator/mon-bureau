"""Dessine la dentelle, la frise et les étoiles, puis les inscrit dans les feuilles de style."""
import re, math, urllib.parse
T = 48  # côté d'un motif

def fil(d, l=2.3):
    return f'<path d="{d}" stroke-width="{l}"/>'
def fleur(x, y, r=1.0):
    s = ''
    for k in range(6):
        a = math.radians(60*k+30); cx, cy = x+7.2*r*math.cos(a), y+7.2*r*math.sin(a)
        s += f'<ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="{3.9*r:.1f}" ry="{2.5*r:.1f}" transform="rotate({60*k+30} {cx:.1f} {cy:.1f})" stroke-width="1.9"/>'
    return s + f'<circle cx="{x}" cy="{y}" r="{2.2*r:.1f}" stroke-width="1.9"/>'
def feston():
    s = ''
    for k in range(4):
        x = 12*k; s += fil(f'M{x} 9C{x} 1 {x+12} 1 {x+12} 9', 2.4) + f'<circle cx="{x+6}" cy="1.9" r="1" stroke-width="1.4"/>' + fil(f'M{x+6} 4V10', 1.5)
    return s
def bande():  # bord haut, se répète horizontalement
    s = feston() + fil(f'M0 10H{T}', 3) + fil(f'M0 14H{T}', 1.5) + fil(f'M0 42H{T}', 1.5) + fil(f'M0 46H{T}', 3)
    s += fleur(24, 28) + fleur(0, 28) + fleur(48, 28)
    s += fil('M12 14V21M12 35V42M36 14V21M36 35V42M12 21L7 25M12 21L17 25M12 35L7 31M12 35L17 31M36 21L31 25M36 21L41 25M36 35L31 31M36 35L41 31M24 14V18M24 38V42M0 14V18M0 38V42M48 14V18M48 38V42', 1.8)
    return s
def coin():  # haut gauche
    s = ''
    for g in ('', f' transform="matrix(0 1 1 0 0 0)"'):
        s += f'<g{g}>' + ''.join(fil(f'M{x} 9C{x} 1 {x+12} 1 {x+12} 9', 2.4) + f'<circle cx="{x+6}" cy="1.9" r="1" stroke-width="1.4"/>' for x in (12, 24, 36)) + fil('M12 9C12 3 9 5 8 8', 2.2) + fil('M10 10H48', 3) + fil('M14 14H48', 1.5) + fil('M42 42H48', 1.5) + fil('M46 46H48', 3) + fil('M30 14V19M18 14L22 20M42 14V19M42 37V42M46 28H48', 1.8) + '</g>'
    return s + fleur(30, 30, 1.25)
def monde(contenu, w, h, fond):
    """Fond de tulle, ombre portée, fil beige épais, puis reflet clair."""
    epais = re.sub(r'stroke-width="([\d.]+)"', lambda m: f'stroke-width="{float(m[1])*1.3:.1f}"', contenu)
    clair = re.sub(r'stroke-width="([\d.]+)"', lambda m: f'stroke-width="{float(m[1])*.75:.1f}"', contenu)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">'
            f'<path d="{fond}" fill="#e6d2ab" fill-opacity=".5" fill-rule="evenodd"/><g fill="none" stroke-linecap="round" stroke-linejoin="round">'
            f'<g stroke="#4a1029" stroke-opacity=".3" transform="translate(1 1.6)">{contenu}</g><g stroke="#d3b988">{epais}</g><g stroke="#f8edd3" transform="translate(-.3 -.5)">{clair}</g></g></svg>')
def uri(svg):
    return 'url("data:image/svg+xml,' + urllib.parse.quote(svg, safe=" =:/'(),.-;").replace('%22', "'") + '")'

n = 3*T
# clipPath : aucun motif ne déborde sur la case voisine
def case(c, x, y, r):
    return f'<g transform="translate({x} {y}) rotate({r} {T/2} {T/2})"><svg width="{T}" height="{T}" overflow="hidden">{c}</svg></g>'
cadre = ''.join(case(coin(), x, y, r) for x, y, r in ((0, 0, 0), (2*T, 0, 90), (2*T, 2*T, 180), (0, 2*T, 270)))
cadre += ''.join(case(bande(), x, y, r) for x, y, r in ((T, 0, 0), (2*T, T, 90), (T, 2*T, 180), (0, T, 270)))
frise = f'<g transform="rotate(180 {T/2} {T/2})">{bande()}</g>'

def etoile(x, y, r, a):
    p = [(r*(1 if k % 2 == 0 else .45)*math.sin(math.pi*k/5), -r*(1 if k % 2 == 0 else .45)*math.cos(math.pi*k/5)) for k in range(10)]
    pts = ' '.join(f'{u:.1f},{v:.1f}' for u, v in p)
    rais = ''.join(f'<path d="M0 0L{p[k][0]:.1f} {p[k][1]:.1f}L{p[k+1][0]:.1f} {p[k+1][1]:.1f}z" fill="#f3d67e"/>' for k in range(0, 10, 2))
    return f'<g transform="translate({x} {y}) rotate({a})"><polygon points="{pts}" fill="#3a0c20" fill-opacity=".35" transform="translate(1.5 2.5)"/><polygon points="{pts}" fill="#bd9132"/>{rais}</g>'
etoiles = '<svg xmlns="http://www.w3.org/2000/svg" width="440" height="396">' + etoile(66, 70, 13, -12) + etoile(300, 30, 9, 20) + etoile(395, 215, 13, 14) + etoile(170, 255, 10, -20) + etoile(40, 345, 9, 8) + etoile(270, 350, 12, 30) + '</svg>'

regle = ':root{--dentelle:' + uri(monde(cadre, n, n, f'M9 9H{n-9}V{n-9}H9zM47 47V{n-47}H{n-47}V47z')) + ';--frise:' + uri(monde(frise, T, T, f'M0 0H{T}V39H0z')) + ';--etoiles:' + uri(etoiles) + '}'
for f in ('app/index.html', 'site/index.html'):
    s = open(f).read()
    s = re.sub(r'\n?:root\{--dentelle:[^\n]*', '', s)
    s = s.replace('<style>', '<style>\n' + regle, 1)
    open(f, 'w').write(s)
