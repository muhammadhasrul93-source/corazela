#!/usr/bin/env python3
"""
Bina peta varian CJ untuk auto-order:  python3 automation/build_variants.py
- Tarik varian setiap produk dari CJ, padankan dengan pilihan (Colour/Size/Style) di products.json
- Tulis automation/variants.gs (PERSENDIRIAN, .gitignore) -> tampal sebagai fail kedua dalam Apps Script
- Tandakan kombinasi yang tiada stok di CJ dalam products.json ("na") supaya pelanggan tak boleh pilih
Jalankan semula setiap kali tambah/ubah produk.
"""
import itertools, json, os, re, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT); sys.argv = sys.argv[:1]
import cj_import as cj
n=lambda s: re.sub(r'[^a-z0-9]','',str(s).lower())
def norm_size(s):
    s=str(s); m=re.fullmatch(r'(?:size|eu)?\s*(\d{2})',s.strip(),re.I)
    return 'EU '+m.group(1) if m and 30<=int(m.group(1))<=46 else s
KEYMAP={'colour':'color','size':'size','size (height)':'size','style':'style'}
GEN={'browncoffeecolor':'Coffee Brown','beanpink':'Dusty Pink','letterdbrown':'Brown (D charm)','letterdblack':'Black (D charm)',
 'letterdbeige':'Beige (D charm)','beansand':'Sand','gingerye':'Ginger Yellow','slabstonegray':'Stone Grey','caramelcolor':'Caramel','armygreen':'Army Green',
 'khakiset':'Khaki (2-piece set)','whiteset':'White (2-piece set)','blackset':'Black (2-piece set)','indigosuit':'Indigo','greysuit':'Grey','greensuit':'Green',
 'lotusrootflour':'Lavender Pink','lightgraywithbrown':'Light Grey & Brown','beigewithblue':'Beige & Blue','beigewithbrown':'Beige & Brown','xxl':'2XL',
 'navyblue':'Navy','gray':'Grey','redwine':'Wine Red','purplishred':'Plum Red','yellowishbrown':'Tan','greypink':'Dusty Pink',
 'greygreen':'Sage Green','leopard':'Leopard Print','photocolor':'As Pictured','blackandwhite':'Black & White','whiteprint':'Patterned White',
 'rubberpowder':'Rose Pink','drakblue':'Dark Blue','beigeapricot':'Apricot','whitepink':'Pink & White','lotusrootpurple':'Lavender',
 'dinosaurparadise':'Dinosaur','littleelephantpiglet':'Little Elephant','graycletterset':'Grey','navybluecletterset':'Navy (letter C)'}
def SYN(rv, dvals):
    k=n(rv)
    if k in GEN: return GEN[k]
    m=re.fullmatch(r'(\d+)\s*style',str(rv).strip(),re.I)
    if m: return 'Style '+m.group(1)
    if re.fullmatch(r'[A-J]',str(rv).strip()):
        return ('Style ' if 'Style '+str(rv).strip() in dvals else 'Pattern ')+str(rv).strip()
    m2=re.fullmatch(r'(?:size)?\s*(\d{2})\.?',str(rv).strip(),re.I)
    if m2 and 'EU '+m2.group(1) in dvals: return 'EU '+m2.group(1)
    if k in ('offwhite','bleaching'):
        for c in ('Off-White','Ivory'):
            if c in dvals: return c
    if len(dvals)==1 and dvals[0]=='Free Size': return 'Free Size'
    return None
d=json.load(open(os.path.join(ROOT,'products.json'))); src=json.load(open(os.path.join(ROOT,'sources.json')))
manual=json.load(open(os.path.join(HERE,'optmap.json'))) if os.path.exists(os.path.join(HERE,'optmap.json')) else {}  # pid -> pilihan -> nilai CJ -> nilai laman
raw={}
for p in d['products']:
    if p.get('hidden'): continue
    pid=(src.get(p['id']) or {}).get('pid') or p['id'][3:]
    det=cj.detail(pid); time.sleep(1.1)
    raw[p['id']]={'keys':det.get('productKeyEn'),'variants':[{'vid':v.get('vid'),'key':v.get('variantKey')} for v in det.get('variants') or []]}
K=lambda c: json.dumps(c,sort_keys=True,ensure_ascii=False,separators=(',',':'))
res={}; problems=[]
for p in d['products']:
    if p['id'] not in raw: continue
    r=raw[p['id']]; keys=[k.strip().lower() for k in (r['keys'] or '').split('-')] if r['keys'] else []
    opts=p.get('options') or {}
    vmap={}
    for v in r['variants']:
        parts=str(v['key'] or '').split('-')
        if any(x.strip().lower() in ('2pcs','gxy') for x in parts): continue
        combo={}
        ok=True
        for dk,dvals in opts.items():
            want=KEYMAP.get(dk.lower(),dk.lower())
            idx=[i for i,k in enumerate(keys) if k in (want,'colour' if want=='color' else want) or (want=='size' and ('size' in k or 'height' in k or k=='age'))]
            if not idx or len(parts)!=len(keys): ok=False; break
            rv=parts[idx[0]]
            cand=[x for x in dvals if n(x)==n(rv) or n(x)==n(norm_size(rv))]
            syn=SYN(rv, dvals)
            if not cand and syn in dvals: cand=[syn]
            mk=manual.get(p['id'],{}).get(dk,{}).get(rv)
            if mk: cand=[mk]
            if not cand: ok=False; problems.append((p['id'],p['name'],dk,rv,dvals)); break
            combo[dk]=cand[0]
        if ok:
            vmap[K(combo)]=v['vid']
    # coverage: all display combos?
    allc=[dict(zip(opts.keys(),c)) for c in itertools.product(*opts.values())] if opts else [{}]
    miss=[c for c in allc if K(c) not in vmap]
    if not opts and r['variants']: vmap['{}']=r['variants'][0]['vid']; miss=[]
    res[p['id']]={'map':vmap,'missing':len(miss),'total':len(allc)}
    if miss: p['na']=[K(c) for c in miss]
    else: p.pop('na',None)
seen=set()
for pr in problems:
    k=(pr[0],pr[2],pr[3])
    if k in seen: continue
    seen.add(k); print('UNMATCHED',pr[1],'|',pr[2],'|',repr(pr[3]),'| opts:',pr[4])
print('---')
for pid,v in res.items():
    if v['missing']: print('COVERAGE',pid,v['missing'],'/',v['total'])
out={k:v['map'] for k,v in res.items()}
open(os.path.join(HERE,'variants.gs'),'w').write('// JANA AUTOMATIK oleh build_variants.py — peta pilihan laman -> vid CJ. JANGAN muat naik ke GitHub.\nvar CJ_VARIANTS = '+json.dumps(out,ensure_ascii=False,separators=(',',':'))+';\n')
json.dump(d,open(os.path.join(ROOT,'products.json'),'w'),ensure_ascii=False,indent=1)
print('variants.gs:',sum(len(v) for v in out.values()),'kombinasi;', sum(v['missing'] for v in res.values()),'kombinasi tiada stok ditanda')
