#!/usr/bin/env python3
"""Measure the ATLAS palette: min pairwise dE76 between category hues, and WCAG contrast of each hue on each ground.
Source system: the patient-monitor trace colour code (ECG green, SpO2 cyan, arterial-pressure red, temperature yellow) plus antiseptic and marker dyes (iodine, gentian violet, fluorescence marker), on a monitor-black ground; the day zone is surgical-drape green-white. Exit 1 on any failure."""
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

# category hue -> (night, day)   ground: night monitor black-teal / day surgical drape
GROUND = {'night':'#030d0f','night2':'#08191d','day':'#e6efea','day2':'#e9dfc3'}
CAT = {
 'component': ('#34c6e8','#0a82a6'),   # SpO2 trace cyan
 'module':    ('#4ae38a','#0f7a4c'),   # ECG trace green
 'function':  ('#f1c232','#8c7000'),   # temperature trace yellow
 'endpoint':  ('#ff6b57','#b8321f'),   # arterial pressure red
 'database':  ('#d9a066','#7a3e1a'),   # povidone-iodine amber
 'external':  ('#a78bfa','#6240c8'),   # gentian violet
 'package':   ('#b4c0cc','#34363c'),   # gauze grey
 'signal':    ('#ff3ec9','#a8157f'),   # fluorescence marker: the signal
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
