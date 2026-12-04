#!/usr/bin/env python3
"""Measure the ATLAS palette: min pairwise dE76 between category hues, and WCAG contrast of each hue on each ground.
Source system: nautical chart colours (IHO night/day charts) and IALA buoyage marks. Exit 1 on any failure."""
import itertools, json, sys

def lin(c): c/=255; return c/12.92 if c<=0.03928 else ((c+0.055)/1.055)**2.4
def rgb(h): h=h.lstrip('#'); return tuple(int(h[i:i+2],16) for i in (0,2,4))
def lum(h): r,g,b=map(lin,rgb(h)); return 0.2126*r+0.7152*g+0.0722*b
def contrast(a,b): la,lb=lum(a),lum(b); hi,lo=max(la,lb),min(la,lb); return (hi+0.05)/(lo+0.05)
def lab(h):
    r,g,b=map(lin,rgb(h))
    x=(0.4124*r+0.3576*g+0.1805*b)/0.95047; y=0.2126*r+0.7152*g+0.0722*b; z=(0.0193*r+0.1192*g+0.9505*b)/1.08883
    f=lambda t: t**(1/3) if t>0.008856 else 7.787*t+16/116
    return (116*f(y)-16, 500*(f(x)-f(y)), 200*(f(y)-f(z)))
def de(a,b): return sum((p-q)**2 for p,q in zip(lab(a),lab(b)))**0.5

# category hue -> (night, day)   ground: night chart navy / day chart paper
GROUND = {'night':'#06121e','night2':'#0c2033','day':'#f4ecd8','day2':'#e9dfc3'}
CAT = {
 'component': ('#34c6e8','#0a82a6'),   # deep-water cyan
 'module':    ('#3ccf7c','#14724a'),   # IALA starboard green
 'function':  ('#f1c232','#8c7000'),   # special-mark yellow
 'endpoint':  ('#ff6b57','#b8321f'),   # IALA port red
 'database':  ('#d9a066','#7a3e1a'),   # charted land ochre
 'external':  ('#a78bfa','#6240c8'),   # buoy violet
 'package':   ('#b4c0cc','#34363c'),   # sounding slate
 'signal':    ('#ff3ec9','#a8157f'),   # chart magenta: hazard / the argument
}
ok=True; out={'night':{}, 'day':{}}
for mode,i,grounds in (('night',0,('night','night2')),('day',1,('day','day2'))):
    names=list(CAT); hues={n:CAT[n][i] for n in names}
    worst=min(((de(hues[a],hues[b]),a,b) for a,b in itertools.combinations(names,2)))
    print(f'{mode}: min pairwise dE76 = {worst[0]:.1f} ({worst[1]} vs {worst[2]})', 'OK' if worst[0]>=30 else 'FAIL'); ok&=worst[0]>=30
    for n in names:
        cs=[contrast(hues[n],GROUND[g]) for g in grounds]; bad=min(cs)<4.5
        print(f'  {n:10s} {hues[n]}  contrast {cs[0]:.2f} / {cs[1]:.2f}', 'OK' if not bad else 'marks+large text only (>=3)'); 
        if min(cs)<3: ok=False; print('   FAIL <3')
    out[mode]=hues
if len(sys.argv)>1: json.dump({'ground':GROUND,'cat':out}, open(sys.argv[1],'w'), indent=1)
sys.exit(0 if ok else 1)
