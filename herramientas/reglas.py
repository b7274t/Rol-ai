#!/usr/bin/env python3
"""Genera src/datos/ a partir del SRD 5.1 oficial en español (CC-BY-4.0). Necesita poppler (pdftohtml y pdftotext).

  curl -o srd.pdf https://media.wizards.com/2023/downloads/dnd/SRD_CC_v5.1_ES.pdf
  python3 herramientas/reglas.py srd.pdf
"""
import html, json, os, re, subprocess, sys, unicodedata, xml.etree.ElementTree as ET
from collections import defaultdict

def leer(pdf, ultima):
    x = subprocess.run(['pdftohtml','-xml','-i','-q','-stdout','-l',str(ultima),pdf],capture_output=True,check=True).stdout
    b = subprocess.run(['pdftotext','-bbox','-l',str(ultima),pdf,'-'],capture_output=True,check=True).stdout.decode()
    pal = defaultdict(list); n = 0
    for l in b.splitlines():
        if '<page ' in l: n += 1
        m = re.search(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*)</word>', l)
        if m: pal[n].append((*[float(v)*1.5 for v in m.groups()[:4]], html.unescape(m[5])))
    fuentes = {}; trozos = []
    for p in ET.fromstring(x):
        for f in p.findall('fontspec'): fuentes[f.get('id')] = (int(f.get('size')), f.get('color'))
        for t in p.findall('text'):
            crudo = re.sub(r'^<text[^>]*>|</text>\s*$','',ET.tostring(t,encoding='unicode'))
            crudo = html.unescape(re.sub(r'<(?!/?[bi]>)[^>]+>','',crudo)).replace('\xa0',' ')
            top = int(t.get('top'))
            if top > 1090: continue   # pie de página
            if fuentes[t.get('font')][0] <= 10 and crudo.strip() in ('2', '3') and trozos:   # superíndice de m² y m³
                u = trozos[-1]; trozos[-1] = (*u[:6], u[6].rstrip()+'²³'[int(crudo)-2]+' '); continue
            trozos.append((int(p.get('number')), top, int(t.get('left')), int(t.get('width')), *fuentes[t.get('font')], crudo))
    return trozos, pal

pelar = lambda s: re.sub(r'<[^>]+>','',s)

def bloques(pdf, ultima=437):
    trozos, pal = leer(pdf, ultima)
    # líneas: trozos seguidos a la misma altura y en la misma columna
    lineas = []
    for pag, top, izq, ancho, tam, color, txt in trozos:
        clase = 'h%d'%tam if color == '#933634' and tam >= 18 else 't' if tam == 14 else 'T' if tam in (17,18) and txt.strip().startswith('<b>') else 'p'
        u = lineas[-1] if lineas else None
        if u and u['c'] == clase and u['pag'] == pag and abs(u['top']-top) <= 5 and izq >= u['der']-6:
            u['txt'] += txt; u['der'] = izq+ancho; continue
        lineas.append(dict(c=clase, pag=pag, top=top, izq=izq, der=izq+ancho, txt=txt))
    out = []
    for l in lineas:
        t = l['txt']; limpio = pelar(t).strip(); u = out[-1] if out else None
        if l['c'][0] == 'h':
            if not limpio: continue
            if u and u['c'] == l['c'] and u['pag'] == l['pag'] and 0 < l['top']-u['fin'] < 1.6*int(l['c'][1:]): u['txt'] += ' '+limpio; u['fin'] = l['top']; continue
            out.append(dict(c=l['c'], pag=l['pag'], fin=l['top'], txt=limpio)); continue
        if l['c'] == 'T': 
            if limpio: out.append(dict(c='T', pag=l['pag'], txt=limpio))
            continue
        if l['c'] == 't':
            if u and u['c'] == 't' and u['pag'] == l['pag'] and abs(l['top']-u['fin']) < 60: u['lin'].append(l); u['fin'] = l['top']
            elif limpio: out.append(dict(c='t', pag=l['pag'], lin=[l], fin=l['top']))
            continue
        if not limpio:
            if u and u['c'] == 'p': u['corta'] = True
            continue
        vinieta = limpio.startswith('•')
        cont = u and u['c'] == 'p' and not u.get('corta') and not t.startswith('  ') and not vinieta and not re.match(r'^(<i>)?<b>', t.strip())
        if cont and l['pag'] == u['pag'] and l['top'] - u['fin'] > 24 and l['top'] > u['fin']: cont = False   # hueco: párrafo nuevo
        s = re.sub(r'\s+',' ',t).strip()
        if cont: u['ren'].append(s); u['txt'] = u['txt'][:-1]+s if re.search(r'[a-zñáéíóú]-$', u['txt']) and s[0].islower() else u['txt']+' '+s; u['fin'] = l['top']
        else: out.append(dict(c='p', pag=l['pag'], txt=s, ren=[s], fin=l['top']))
    for b in out:
        if b['c'] == 't': b['filas'] = tabla(b, pal)
        elif 'txt' in b: b['txt'] = re.sub(r'\s+([,.;:)])',r'\1',re.sub(r'\s+',' ',b['txt'])).strip()
    return out

def tabla(b, pal):
    """Reparte las palabras en columnas usando los huecos verticales que atraviesan toda la tabla."""
    L = b['lin']; izq = min(l['izq'] for l in L)-3; der = max(l['der'] for l in L)+3
    ancha = der-izq > 420
    if not ancha: der = max(der, izq+350)
    filas = []
    tops = sorted({l['top'] for l in L if pelar(l['txt']).strip()})
    ws = [w for w in pal[b['pag']] if izq <= w[0] <= der and any(-8 <= w[1]-t <= 9 for t in tops)]
    for w in sorted(ws, key=lambda w:(round(w[1]), w[0])):
        if filas and abs(filas[-1][0]-w[1]) <= 5: filas[-1][1].append(w)
        else: filas.append([w[1],[w]])
    celdas = []
    for y, fs in filas:
        fs.sort(key=lambda w:w[0]); c = [[fs[0][0],fs[0][2],fs[0][4]]]
        for w in fs[1:]:
            if w[0]-c[-1][1] < 6.2: c[-1][1] = w[2]; c[-1][2] += ' '+w[4]
            else: c.append([w[0],w[2],w[4]])
        for x in c: x[2] = re.sub(r'\bm ([23])(?= |$)', lambda m: 'm'+'²³'[int(m[1])-2], x[2]).replace(' /', '/')
        celdas.append(c)
    return columnas(celdas)

def columnas(celdas):
    if not celdas: return []
    n = max(len(c) for c in celdas)
    if n == 1: return [[c[0][2]] for c in celdas]
    modelo = [c for c in celdas if len(c) == n]
    col = [[min(c[i][0] for c in modelo), max(c[i][1] for c in modelo)] for i in range(n)]
    filas = []
    for c in celdas:
        f = ['']*n
        for a, z, t in c:
            i = max(range(n), key=lambda i: (min(z,col[i][1])-max(a,col[i][0]), -abs(a-col[i][0])))
            f[i] = (f[i]+' '+t).strip()
        # renglón sin primera columna, o en minúscula: continúa la fila anterior
        if filas and (not f[0] or (f[0][0].islower() and sum(map(bool,f)) == 1)) and len(filas) > 0: filas[-1] = [(x+' '+y).strip() for x, y in zip(filas[-1], f)]
        else: filas.append(f)
    return filas

# ---------------------------------------------------------------- texto de la app
# Formato: un párrafo por renglón, **así** los títulos dentro del texto y |a|b| las filas de tabla.
def sin_tildes(t): return ''.join(c for c in unicodedata.normalize('NFD', t) if not unicodedata.combining(c))
def ide(t): return re.sub(r'[^a-z0-9]+', '-', sin_tildes(t).lower()).strip('-')
def parrafo(t):
    t = re.sub(r'<i>\s*<b>(.*?)</b>\s*</i>|<b>\s*<i>(.*?)</i>\s*</b>|<b>(.*?)</b>', lambda m: '**'+(m[1] or m[2] or m[3]).strip()+'** ', t)
    t = re.sub(r'<[^>]+>', '', t).replace('** **', ' ')
    return re.sub(r'\s+([,.;:)])', r'\1', re.sub(r'\s+', ' ', t)).strip()
def tablero(b):
    f = b['filas']
    if max(len(x) for x in f) == 1:   # recuadro de texto, no tabla
        t = ' '.join(x[0] for x in f)
        return re.sub(r' (?=(?:Paquete|Pacto) de(?:l)? [^.()]{3,40}(?: \(|\. ))', '\n', t)
    while len(f) > 1 and (not f[0][0] or ('' in f[0] and f[1][0][:1].islower())):   # encabezado en dos renglones
        f = [[(a+' '+c).strip() for a, c in zip(f[0], f[1])]] + f[2:]
    f = [f[0]] + [x for x in f[1:] if x != f[0]]
    return '\n'.join('|'+'|'.join(x)+'|' for x in f)
def texto(bs):
    out = []
    for b in bs:
        if b['c'] == 't': out.append(tablero(b))
        elif b['c'][0] == 'h' or b['c'] == 'T': out.append('**'+b['txt'].rstrip('.')+'.**')
        else: out.append(parrafo(b['txt']))
    return '\n'.join(x for x in out if x)
def partir(bs, *niveles):
    """[(título, bloques)] cortando en los títulos de esos tamaños. Lo previo al primero va con título ''."""
    out = [('', [])]
    for b in bs:
        if b['c'] in niveles: out.append((b['txt'], []))
        else: out[-1][1].append(b)
    return out
def con_titulos(t):
    """Separa 'intro' y [{nombre, texto}] por los **títulos.** al inicio de un renglón."""
    intro, items = [], []
    for r in t.split('\n'):
        m = re.match(r'\*\*(.+?)[.:]?\*\*\s*(.*)', r)
        if m: items.append(dict(nombre=m[1].strip(), texto=m[2]))
        elif items: items[-1]['texto'] = (items[-1]['texto']+'\n'+r).strip()
        else: intro.append(r)
    return '\n'.join(intro), items
def entre(B, a, z, desde=0):
    i = next(k for k, b in enumerate(B) if k >= desde and b['c'][0] == 'h' and b['txt'].startswith(a))
    f = next((k for k, b in enumerate(B) if k > i and b['c'][0] == 'h' and int(b['c'][1:]) >= 27 and b['txt'].startswith(z)), len(B))
    return B[i:f]

SUBCLASE = {'Bárbaro': 'Senda del Berserker', 'Bardo': 'Colegio del Conocimiento', 'Brujo': 'El Infernal', 'Clérigo': 'Dominio de la Vida',
  'Druida': 'Círculo de la Tierra', 'Explorador': 'Cazador', 'Guerrero': 'Campeón', 'Hechicero': 'Linaje Dracónico', 'Mago': 'Escuela de Evocación',
  'Monje': 'Camino de la Mano Abierta', 'Paladín': 'Juramento de Entrega', 'Pícaro': 'Ladrón'}
CON_OPCIONES = {'Estilo de Combate', 'Metamagia', 'Beneficio del Pacto', 'El Cazador y la Presa', 'Tácticas Defensivas', 'Ataque Múltiple', 'Defensa de Cazador Experto', 'Invocaciones Sobrenaturales'}

def rasgo(nombre, bs):
    r = dict(nombre=nombre, texto=texto(bs))
    if nombre in CON_OPCIONES:
        r['texto'], ops = con_titulos(r['texto'])
        r['opciones'] = [dict(id=ide(o['nombre']), **o) for o in ops]
    return r

def clases(B):
    out = []; n = list(SUBCLASE)
    for c in n:
        i = next(k for k, b in enumerate(B) if b['c'] == 'h39' and b['txt'] == c)
        f = next(k for k, b in enumerate(B) if k > i and b['c'] == 'h39')
        bs = B[i+1:f]
        t = next(k for k, b in enumerate(bs) if b['c'] == 'T' and b['txt'].lower().startswith('el '))
        inicio, tab, resto = bs[:t], bs[t+1], bs[t+2:]
        while resto[0]['c'] == 't': tab['filas'] += resto.pop(0)['filas']   # tabla cortada por la página
        s = next(k for k, b in enumerate(resto) if b['c'][0] == 'h' and b['txt'] == SUBCLASE[c])
        propios, sub = resto[:s], resto[s+1:]
        rs = [rasgo(a, x) for a, x in partir(propios, 'h21', 'h27') if x and a]
        inv = [r for r in rs if r['nombre'] == 'Invocaciones Sobrenaturales']
        if inv: rs.remove(inv[0]); inv[1]['opciones'] = inv[0]['opciones'] or inv[1]['opciones']; inv[1]['texto'] = inv[1]['texto'] or inv[0]['texto']; inv[0]['opciones'] or None
        ps = partir(sub, 'h18')
        datos = {a: x for a, x in partir(inicio, 'h18')}
        filas = [re.sub('—Espacios.*?— ?', '', r).split('|')[1:-1] for r in tablero(tab).split('\n')]
        filas[0][:2] = ['Nivel', 'Bon. por competencia']
        filas = [filas[0]]+[f for f in filas[1:] if f[0].isdigit()]
        # Nivel de cada rasgo: la primera fila de la tabla que lo nombra. En la subclase, el primero que dice su texto.
        col = filas[0].index('Rasgos'); primero = {}
        for f in filas[1:]:
            for x in re.split(r', (?![^(]*\))', f[col]): primero.setdefault(ide(x.split(' (')[0]), int(f[0]))
        for x in rs: x['nivel'] = primero.get(ide(x['nombre'])) or primero.get(ide(x['nombre']).replace('conjuros-caracteristicos', 'conjuro-caracteristico'))
        rs = [x for x in rs if x['nivel']]   # los demás son presentaciones de la subclase
        subs = [rasgo(a, x) for a, x in ps[1:]]
        for x in subs:
            m = re.search(r'nivel(?:es)? (\d+)', x['texto']); x['nivel'] = int(m[1]) if m else 0
        for x in subs: x['nivel'] = x['nivel'] or min(y['nivel'] for y in subs if y['nivel'])
        comp = texto(datos['Competencias'])
        salv = [sin_tildes(x)[:3].lower() for x in re.search(r'salvación:\*\* (.*)', comp)[1].rstrip('.').split(', ')]
        hab = re.search(r'Habilidades:\*\* escoge (\w+) (?:de entre (.*)|cualesquiera)', comp)
        hab = [dict(dos=2, tres=3, cuatro=4)[hab[1]], [ide(x) for x in re.split(r', | y ', hab[2].rstrip('.'))] if hab[2] else None]
        out.append(dict(id=ide(c), nombre=c, equipo=[parrafo(b['txt']).lstrip('• ') for b in datos['Equipo'] if b['txt'].startswith('•')],
          dg=int(re.search(r'1d(\d+)', texto(datos['Puntos de golpe']))[1]), salv=salv, habilidades=hab, competencias=comp, tabla=filas, rasgos=rs,
          sub=dict(id=ide(SUBCLASE[c]), nombre=SUBCLASE[c], texto=texto(ps[0][1]), rasgos=subs)))
    return out

def razas(B):
    out = []
    for nombre, bs in partir(entre(B, 'Elfo', 'Bárbaro'), 'h27')[1:]:
        ps = partir(bs, 'h21', 'h18'); prin = next(x for a, x in ps if a.startswith('Atributos'))
        intro, rs = con_titulos(texto(prin))
        rs = [x for x in rs if not (x['texto'].startswith('|') and any(y is not x and y['nombre'] == x['nombre'] and y.update(texto=y['texto']+'\n'+x['texto']) is None for y in rs))]
        out.append(dict(id=ide(nombre), nombre=nombre, texto=intro, rasgos=rs, sub=[]))
        for a, x in ps:
            if a and not a.startswith('Atributos'):
                i, r = con_titulos(texto(x)); out[-1]['sub'].append(dict(id=ide(a), nombre=a, texto=i, rasgos=r))
    return out

def conjuros(B):
    listas = {}
    for cl, bs in partir(entre(B, 'Listas de conjuros', 'Descripciones de conjuros'), 'h21')[1:]:
        for b in bs:
            for r in b.get('ren', []): listas.setdefault(ide(r), []).append(ide(cl.replace('Conjuros de ', '')))
    out = []
    for n, bs in partir(entre(B, 'Descripciones de conjuros', 'Trampas'), 'h18')[1:]:
        cab = parrafo(bs[0]['txt'])
        d = dict(id=ide(n), nombre=n)
        m = re.match(r'(?:Truco de )?(\w+)(?: nivel (\d))?', cab)
        d['nivel'] = int(m[2] or 0); d['escuela'] = m[1].capitalize()
        if 'ritual' in cab: d['ritual'] = True
        cuerpo = []; d['duracion'] = ''
        for b in bs[1:]:
            t = texto([b]); m = re.match(r'\*\*(Tiempo de lanzamiento|Alcance|Componentes|Duración):?\*\*:?\s*(.*)', t, re.S)
            if m: d[{'T': 'tiempo', 'A': 'alcance', 'C': 'componentes', 'D': 'duracion'}[m[1][0]]] = m[2]
            else: cuerpo.append(t)
        m = re.match(r'(.*?\b(?:minutos?|horas?|asaltos?|Instantáneo)) (?=[A-ZÁÉÍÓÚ])(.*)', d['duracion'], re.S)
        if m: d['duracion'] = m[1]; cuerpo.insert(0, m[2])   # sin renglón en blanco en el PDF
        d['texto'] = '\n'.join(cuerpo); d['clases'] = listas.pop(d['id'], [])
        out.append(d)
    return out, listas

def filas_de(B, titulo, desde=0):
    for i, b in enumerate(B):
        if i >= desde and b['c'] == 'T' and b['txt'] == titulo and B[i+1]['c'] == 't':
            f = []; k = i+1
            while B[k]['c'] == 't': f += B[k]['filas']; k += 1
            return [x for x in f if x[0] != f[0][0]] if titulo not in ('Capacidad',) else f
    raise KeyError(titulo)

def equipo(B):
    E = entre(B, 'Equipo', 'Dotes', next(k for k, b in enumerate(B) if b['c'] == 'h39' and b['txt'] == 'Equipo'))
    desc = {}
    for t, bs in partir(E, 'h27', 'h21', 'h18'):
        for it in con_titulos(texto([b for b in bs if b['c'] == 'p']))[1]: desc[ide(it['nombre'])] = it['texto']
    out = []; ids = set()
    def pon(nombre, tipo, grupo, precio, peso, **k):
        i = ide(re.sub(r'\s*\(.*', '', nombre)) if tipo != 'paquete' else ide(nombre)
        if i in ids: i += '-'+ide(grupo).split('-')[0]
        ids.add(i)
        d = dict(id=i, nombre=nombre, tipo=tipo, grupo=grupo, precio=precio.replace(' ', ' '), peso=peso, **k)
        for c in (i, i+'s', i.rstrip('s'), ide(nombre.split(' (')[0].split(',')[0]), ide(grupo)):
            if c in desc: d['texto'] = desc[c]; break
        out.append({a: v for a, v in d.items() if v not in ('—', '', None)})
    g = ''
    for f in filas_de(E, 'Armas'):
        if not f[1]: g = f[0].replace('Armas ', ''); continue
        pon(f[0], 'arma', g, f[1], f[3], danio=f[2], props=f[4])
    for f in filas_de(E, 'Armaduras'):
        if not f[1]: g = f[0]; continue
        ca = int(re.search(r'\d+', f[2])[0])
        pon(f[0], 'escudo' if g == 'Escudos' else 'armadura', g, f[1], f[5], ca=ca, des=None if 'Des' not in f[2] else 2 if 'máx' in f[2] else 10,
            fue=int(f[3][4:]) if 'Fue' in f[3] else None, sigilo=True if f[4] == 'Desventaja' else None)
    for titulo, tipo in (('Equipo de aventureros', 'equipo'), ('Herramientas', 'herramienta')):
        g = titulo; dentro = {'Canalizadores arcanos': 5, 'Canalizadores druídicos': 4, 'Munición': 4, 'Símbolos sagrados': 3, 'Herramientas de artesano': 17, 'Instrumentos musicales': 10, 'Juegos': 2}; quedan = 0
        for f in filas_de(E, titulo):
            if f[0].startswith('*') or f[1] == '*': continue
            if not f[1]: g = f[0]; quedan = dentro[g]; continue
            if not quedan: g = 'Otros' if tipo == 'equipo' else 'Otras herramientas'
            else: quedan -= 1
            pon(f[0], tipo, g, f[1], f[2])
    for f in filas_de(E, 'Monturas y otros animales'):
        if f[1] and f[0] != 'Elemento': pon(f[0], 'montura', 'Monturas', f[1], '', texto=f'Velocidad {f[2]}. Capacidad de carga {f[3]}.')
    i = next(k for k, b in enumerate(E) if b['c'] == 'T' and b['txt'].startswith('Arreos'))
    k = next(k for k in range(i, len(E)) if E[k]['c'] == 't'); silla = False
    for f in E[k]['filas'][1:]:
        if f[0] == 'Silla': silla = True; continue
        if f[0] == 'Trineo': silla = False
        pon('Silla '+f[0].lower() if silla else f[0], 'montura', 'Arreos y vehículos', f[1], f[2])
    for f in filas_de(E, 'Vehículos acuáticos'): pon(f[0], 'montura', 'Vehículos acuáticos', f[1], '', texto=f'Velocidad {f[2]}.')
    paq = next(tablero(b) for b in E if b['c'] == 't' and 'Paquete de artista' in tablero(b))
    for m in re.finditer(r'(Paquete de [^(]+) \((\d+ po)\)\. (.*)', paq): pon(m[1], 'paquete', 'Paquetes', m[2], '', texto=m[3])
    return out

def magicos(B):
    i = next(k for k, b in enumerate(B) if b['txt' if 'txt' in b else 'c'] == 'Objetos mágicos de la A a la Z'); out = []
    f = next(k for k, b in enumerate(B) if k > i and b.get('txt', '').startswith('Objetos mágicos conscientes'))
    for n, bs in partir(B[i+1:f], 'h18')[1:]:
        cab = parrafo(bs[0]['txt']); m = re.match(r'(.*?), (.*)', cab)
        if re.match('Muerto viviente|Bestia', cab): out[-1]['texto'] += '\n**'+n+'.** '+texto(bs); continue   # criatura del objeto anterior
        d = dict(id=ide(n), nombre=n, tipo='magico', grupo=m[1].split(' (')[0] if m else cab, detalle=cab, texto=texto(bs[1:]))
        if 'sintoniza' in cab: d['sintoniza'] = True
        out.append(d)
    return out

def reglas(B):
    """Capítulos para leer en la app: cada sección con su texto."""
    out = []
    def cap(nombre, bs, corte=('h27',)):
        for t, x in partir(bs, *corte):
            if x: out.append(dict(id=ide(nombre+' '+t), nombre=t or nombre, grupo=nombre, texto=texto(x)))
    cap('Más allá del nivel 1', entre(B, 'Más allá del nivel 1', 'Equipo')[1:])
    car = entre(B, 'Uso de las', 'Estructura de un combate')[1:]
    cap('Características y aventuras', car)
    cap('Combate', entre(B, 'Estructura de un combate', 'Lanzamiento'))
    cap('Lanzamiento de conjuros', entre(B, 'Lanzamiento de conjuros', 'Listas de conjuros')[1:])
    cap('Objetos mágicos', entre(B, 'Objetos mágicos', 'Objetos mágicos de la A')[1:])
    est = entre(B, 'Apéndice MJ-A', 'Apéndice MJ-B')[1:]
    est = [b for b in est if b['c'][0] != 'h' or int(b['c'][1:]) < 39]
    for t, x in partir(est, 'h27', 'h21', 'h18'):
        if not t: continue
        x, _, can = texto(x).partition('\nCansancio\n')
        out.append(dict(id=ide(t), nombre=t, grupo='Estados', texto=x))
        if can:   # recuadro con una tabla en el medio del texto
            can = re.sub(r'\|Nivel\|(.*) Efecto\|', r'\1\n|Nivel|Efecto|', can); can = re.sub(r'\|6\|Muerte\. (.*)\|', r'|6|Muerte.|\n\1', can)
            out.append(dict(id='cansancio', nombre='Cansancio', grupo='Estados', texto=can))
    dio = entre(B, 'Apéndice MJ-B', 'Apéndice MJ-C')[1:]
    cap('Dioses', dio, ('h27', 'h21', 'h18'))
    return out

def trasfondo(B):
    i = next(k for k, b in enumerate(B) if b['c'] == 'h21' and b['txt'] == 'Acólito'); f = next(k for k, b in enumerate(B) if k > i and b['c'] == 'h39')
    ps = dict(partir(B[i+1:f], 'h18')); tb = [r for b in ps['Características recomendadas'] if b['c'] == 't' for r in b['filas']]
    ideas = {}; g = None
    for r in tb:
        if r[0][0] == 'd': g = r[1]; ideas[g] = []
        else: ideas[g].append(r[1])
    return dict(id='acolito', nombre='Acólito', texto=texto([b for b in ps[''] if '<b>' not in b['txt']]), rasgos=[dict(nombre='Refugio del Fiel', texto=texto(ps['Rasgo: Refugio del Fiel']))], ideas=ideas)

def dotes(B):
    bs = entre(B, 'Dotes', 'Uso de las')
    return dict(texto=texto(partir(bs[1:], 'h21')[0][1]), lista=[dict(id=ide(a), nombre=a, texto=texto(x)) for a, x in partir(bs, 'h21')[1:]])

def main(pdf):
    B = bloques(pdf, 393); destino = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'datos'); os.makedirs(destino, exist_ok=True)
    sp, sobran = conjuros(B); d = dotes(B)
    datos = dict(razas=razas(B), clases=clases(B), trasfondos=[trasfondo(B)], dotes=d['lista'], conjuros=sp, objetos=equipo(B), magicos=magicos(B), reglas=reglas(B))
    for n, v in datos.items():
        with open(os.path.join(destino, n+'.js'), 'w') as f:
            f.write('// Generado por herramientas/reglas.py desde el SRD 5.1 (CC-BY-4.0). No editar a mano.\nexport default [\n' + ''.join(json.dumps(x, ensure_ascii=False, separators=(',', ':'))+',\n' for x in v) + '];\n')
        print(n, len(v), os.path.getsize(os.path.join(destino, n+'.js'))//1024, 'KB')
    assert not sobran and all(x['clases'] and x['texto'] for x in sp), 'conjuros incompletos'

if __name__ == '__main__': main(sys.argv[1])
