#!/usr/bin/env python3
"""Construiește indexul de căutare după denumire (folderul firme/) din datele deschise ONRC publicate pe data.gov.ro.

Ieșire:
  firme/meta.json         — data actualizării, sursa, numărul de firme, lista fragmentelor împărțite pe 3 litere
  firme/<ab>.json         — firmele al căror prim cuvânt semnificativ din denumire începe cu „ab”
                            fiecare rând: [denumire, cui, județ, localitate, formă juridică scurtă]

Se rulează din rădăcina depozitului:  python3 scripts/build_firme.py
Variabile opționale (pentru a fixa sursele dacă data.gov.ro își schimbă structura):
  ONRC_URL_FIRME, ONRC_URL_STARE, ONRC_URL_NOMENCLATOR  — URL-uri directe (http(s):// sau file://) către fișiere CSV sau ZIP
  ONRC_INCLUDE_PFA=1                                    — include și PFA / II / IF (indexul devine mult mai mare)
Normalizarea denumirilor trebuie să rămână identică cu cea din compara.js (funcțiile toks / sig).
"""
import csv, io, json, os, re, shutil, sys, tempfile, unicodedata, urllib.parse, urllib.request, zipfile
from collections import defaultdict
from datetime import date

API = 'https://data.gov.ro/api/3/action/'
OUT = 'firme'
SPLIT_OVER = int(os.environ.get('ONRC_SPLIT_OVER', 6000))           # un fragment cu mai multe firme se împarte pe primele 3 litere
STOP = {'sc', 's', 'c', 'sa', 'srl', 'snc', 'scs', 'sca', 'ra', 'societatea', 'societate', 'comerciala', 'compania', 'firma', 'the'}
UA = {'User-Agent': 'analiza-economica-index/1.0 (+https://github.com/ionutbordeianu/analiza-economica)'}
csv.field_size_limit(10 ** 8)


def log(*a):
    print(*a, file=sys.stderr, flush=True)


def strip(s):
    s = unicodedata.normalize('NFD', s or '')
    return ''.join(ch for ch in s if unicodedata.category(ch) != 'Mn').lower().strip()


def toks(s):
    return [t for t in re.sub(r'[^a-z0-9]+', ' ', strip(s)).split() if t]


def sig(s):
    return [t for t in toks(s) if t not in STOP]


def get_json(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
        return json.load(r)


def find_resources():
    """Caută pe data.gov.ro cel mai recent set ONRC care conține fișierul firmelor."""
    env = {k: os.environ.get('ONRC_URL_' + k.upper()) for k in ('firme', 'stare', 'nomenclator')}
    if env['firme']:
        return env, {'pachet': 'URL-uri fixate prin variabile de mediu'}
    pk = []
    for q in ('fq=organization:onrc&sort=metadata_modified%20desc&rows=60',
              'q=' + urllib.parse.quote('firme inregistrate registrul comertului') + '&sort=metadata_modified%20desc&rows=60'):
        try:
            pk += get_json(API + 'package_search?' + q)['result']['results']
        except Exception as e:  # noqa
            log('package_search a eșuat:', e)
    pk.sort(key=lambda p: p.get('metadata_modified', ''), reverse=True)
    for p in pk:
        res = p.get('resources', [])
        def pick(pattern, exclude=None):
            for r in res:
                lab = (r.get('name') or '') + ' ' + (r.get('url') or '')
                if re.search(pattern, lab, re.I) and not (exclude and re.search(exclude, lab, re.I)):
                    return r.get('url')
            return None
        firme = pick(r'od_firme|firme[^/]*\.(csv|zip)', r'stare|caen|reprez|sucurs|nomencl')
        if firme:
            out = {'firme': firme, 'stare': env['stare'] or pick(r'od_stare_firma|stare[_ ]firm', r'n_stare|nomencl'),
                   'nomenclator': env['nomenclator'] or pick(r'n_stare_firma|nomenclator.*stare|stare.*nomenclator')}
            return out, {'pachet': p.get('title') or p.get('name'), 'id': p.get('id'), 'modificat': p.get('metadata_modified'),
                         'url': 'https://data.gov.ro/dataset/' + (p.get('name') or p.get('id') or '')}
    raise SystemExit('Nu am găsit pe data.gov.ro un set ONRC cu fișierul firmelor (od_firme). Setați ONRC_URL_FIRME.')


def fetch(url, want):
    """Descarcă (sau deschide) o resursă; dacă e ZIP, extrage fișierul potrivit. Întoarce calea locală."""
    tmp = tempfile.mkdtemp()
    path = os.path.join(tmp, 'f')
    if url.startswith('file://'):
        shutil.copy(urllib.parse.unquote(url[7:]), path)
    else:
        log('descarc', url)
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=600) as r, open(path, 'wb') as f:
            shutil.copyfileobj(r, f, 1 << 20)
    if zipfile.is_zipfile(path):
        with zipfile.ZipFile(path) as z:
            names = [n for n in z.namelist() if not n.endswith('/')]
            name = next((n for n in names if re.search(want, n, re.I)), None) or max(names, key=lambda n: z.getinfo(n).file_size)
            log('  din arhivă:', name)
            z.extract(name, tmp)
            path = os.path.join(tmp, name)
    return path


def rows(path):
    """Citește un CSV ONRC (separator ^, | , ; sau tab detectat automat); întoarce dicționare cu antet normalizat."""
    with open(path, 'rb') as fb:
        head = fb.read(65536)
    enc = 'utf-8-sig'
    try:
        head.decode('utf-8')
    except UnicodeDecodeError:
        enc = 'cp1250'
    first = head.decode(enc, 'replace').splitlines()[0]
    delim = max(['^', '|', ';', ',', '\t'], key=first.count)
    with open(path, encoding=enc, errors='replace', newline='') as f:
        rd = csv.reader(f, delimiter=delim, quotechar='"')
        hdr = [strip(h).upper().replace(' ', '_') for h in next(rd)]
        for r in rd:
            if r:
                yield dict(zip(hdr, r))


def col(row, *names):
    for n in names:              # întâi potrivirea exactă a antetului, apoi prefixul (ex. ADR_JUDET_COD)
        if n in row:
            return (row[n] or '').strip()
    for n in names:
        for k, v in row.items():
            if k.startswith(n + '_') or k.startswith(n):
                return (v or '').strip()
    return ''


FJ_SHORT = [(r'raspundere limitata|^srl$|s\.?r\.?l', 'SRL'), (r'pe actiuni|^sa$', 'SA'), (r'nume colectiv', 'SNC'),
            (r'comandita.*actiuni', 'SCA'), (r'comandita', 'SCS'), (r'regie autonoma', 'RA'), (r'cooperati', 'COOP'),
            (r'interes economic', 'GIE'), (r'persoana fizica autorizata', 'PFA'), (r'intreprindere individuala', 'II'),
            (r'intreprindere familiala', 'IF'), (r'societate europeana', 'SE'), (r'sucursal', 'SUCURSALA')]


def fj_short(fj, name):
    s = strip(fj)
    for pat, short in FJ_SHORT:
        if re.search(pat, s):
            return short
    t = toks(name)
    for short in ('srl', 'sa', 'snc', 'scs', 'pfa', 'ii', 'if'):
        if t and t[-1] == short:
            return short.upper()
    return (fj or '')[:14]


def main():
    res, src = find_resources()
    log('surse:', json.dumps(res, ensure_ascii=False))
    include_pfa = os.environ.get('ONRC_INCLUDE_PFA') == '1'

    radiat = set()       # coduri de înmatriculare cu stare „radiată”
    if res.get('stare') and res.get('nomenclator'):
        nom = {}
        for r in rows(fetch(res['nomenclator'], r'stare')):
            nom[col(r, 'COD')] = strip(col(r, 'DENUMIRE', 'DEN', 'STARE'))
        bad = {k for k, v in nom.items() if 'radiat' in v or 'radiere' in v}
        log('coduri de stare „radiat”:', sorted(bad))
        for r in rows(fetch(res['stare'], r'stare')):
            if col(r, 'COD') in bad:
                radiat.add(col(r, 'COD_INMATRICULARE', 'NR_INMATRICULARE'))
        log('firme radiate:', len(radiat))
    else:
        log('ATENȚIE: lipsesc fișierele de stare — indexul va include și firmele radiate.')

    best = {}
    n_all = n_pfa = n_rad = n_nocui = 0
    for r in rows(fetch(res['firme'], r'firme')):
        n_all += 1
        name = col(r, 'DENUMIRE')
        cui = re.sub(r'\D', '', col(r, 'CUI', 'COD_FISCAL', 'CIF'))
        reg = col(r, 'COD_INMATRICULARE', 'NR_INMATRICULARE')
        if not name or not cui or int(cui) == 0:
            n_nocui += 1
            continue
        fj = fj_short(col(r, 'FORMA_JURIDICA'), name)
        if not include_pfa and (fj in ('PFA', 'II', 'IF') or reg[:1].upper() == 'F'):
            n_pfa += 1
            continue
        if reg in radiat:
            n_rad += 1
            continue
        best[int(cui)] = [name.strip(), int(cui), col(r, 'ADR_JUDET', 'JUDET').title(), col(r, 'ADR_LOCALITATE', 'LOCALITATE').title(), fj]
    log(f'rânduri: {n_all}; fără CUI: {n_nocui}; PFA/II/IF excluse: {n_pfa}; radiate excluse: {n_rad}; în index: {len(best)}')
    if len(best) < 1000:
        raise SystemExit('Prea puține firme în index — formatul sursei s-a schimbat? Nu suprascriu indexul existent.')

    groups = defaultdict(list)
    for e in best.values():
        s = sig(e[0])
        if s:
            groups[(s[0] + '_')[:2]].append(e)
    split, shards = [], {}
    for k, lst in groups.items():
        if len(lst) > SPLIT_OVER:
            split.append(k)
            for e in lst:
                shards.setdefault((sig(e[0])[0] + '__')[:3], []).append(e)
        else:
            shards[k] = lst

    tmp = OUT + '.tmp'
    shutil.rmtree(tmp, ignore_errors=True)
    os.makedirs(tmp)
    size = 0
    for k, lst in shards.items():
        lst.sort(key=lambda e: e[0])
        p = os.path.join(tmp, k + '.json')
        with open(p, 'w', encoding='utf-8') as f:
            json.dump(lst, f, ensure_ascii=False, separators=(',', ':'))
        size += os.path.getsize(p)
    meta = {'actualizat': date.today().isoformat(), 'sursa': src, 'fisiere': res, 'firme': len(best),
            'fragmente': len(shards), 'split': sorted(split), 'campuri': ['denumire', 'cui', 'judet', 'localitate', 'forma'],
            'pfa_incluse': include_pfa, 'radiate_excluse': bool(radiat)}
    with open(os.path.join(tmp, 'meta.json'), 'w', encoding='utf-8') as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)
    shutil.rmtree(OUT, ignore_errors=True)
    os.rename(tmp, OUT)
    log(f'index scris: {len(shards)} fragmente, {size / 1e6:.1f} MB, {len(split)} prefixe împărțite pe 3 litere')


if __name__ == '__main__':
    main()
