from collections import Counter
from functools import lru_cache
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

WORK=Path('/tmp/mini-detour-carousel')
G=[(r,c) for r in range(4) for c in range(4)]
zero=(0,0); finish=(3,3)
markers=((1,1),(2,1),(3,1))
walls={frozenset(p) for p in (((2,0),(3,0)),((1,1),(1,2)),((2,0),(2,1)),((1,1),(2,1)))}
adj={p: [q for q in G if abs(p[0]-q[0])+abs(p[1]-q[1])==1 and frozenset((p,q)) not in walls] for p in G}
def enumerate_paths(path, marker_index):
    p=path[-1]
    if p==finish:
        if marker_index==3: yield tuple(path)
        return
    for q in adj[p]:
        if q in path: continue
        if q in markers and (marker_index==3 or q!=markers[marker_index]): continue
        yield from enumerate_paths(path+[q],marker_index+(q in markers))
paths=sorted(enumerate_paths([zero],0),key=len)
assert Counter(len(p)-1 for p in paths)=={10:1,12:3}
win=paths[0]
expected=((0,0),(1,0),(1,1),(0,1),(0,2),(1,2),(2,2),(2,1),(3,1),(3,2),(3,3))
assert win==expected

W=1080; H=1350; S=2
IVORY='#F6F1E5'; INK='#151515'; SAFE='#EE540E'; DIM='#6C675F'; LINE='#B3A89A'
fonts={
    'display':'/usr/share/fonts/truetype/open-sans/OpenSans-ExtraBold.ttf',
    'bold':'/usr/share/fonts/truetype/open-sans/OpenSans-Bold.ttf',
    'regular':'/usr/share/fonts/truetype/open-sans/OpenSans-Regular.ttf',
    'mono':'/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf',
}
@lru_cache
def font(kind,sz):return ImageFont.truetype(fonts[kind],sz*S)
def text(x,y,value,sz,kind='regular',f=INK,anchor='lt'):
    p=(int(x*S),int(y*S))
    b=d.textbbox(p,value,font=font(kind,sz),anchor=anchor)
    assert b[0]>=0 and b[1]>=0 and b[2]<=W*S and b[3]<=H*S,(value,b)
    d.text(p,value,font=font(kind,sz),fill=f,anchor=anchor)
def line(pts,fill=INK,width=2,joint=None):
    d.line([(int(x*S),int(y*S)) for x,y in pts],fill=fill,width=width*S,joint=joint)
def rect(l,t,r,b,fill,outline=None,width=2,rad=0):
    d.rounded_rectangle((l*S,t*S,r*S,b*S),rad*S,fill,outline,width*S)
def ell(x,y,r,fill,outline=None,width=2):
    d.ellipse(((x-r)*S,(y-r)*S,(x+r)*S,(y+r)*S),fill,outline,width*S)
X=222; Y=380; Q=159
def center(p):
    r,c=p
    return X+(c+.5)*Q,Y+(r+.5)*Q
def draw_grid(show):
    rect(X,Y,X+4*Q,Y+4*Q,IVORY,INK,7)
    for k in (1,2,3):
        line([(X+k*Q,Y+1),(X+k*Q,Y+4*Q-1)],LINE,2)
        line([(X,Y+k*Q),(X+4*Q,Y+k*Q)],LINE,2)
    if show:
        line([center(v) for v in win],SAFE,17,'curve')
    for edge in walls:
        a,b=sorted(edge)
        if a[0]==b[0]:
            x=X+b[1]*Q;y=Y+a[0]*Q
            line([(x,y),(x,y+Q)],INK,12)
        else:
            x=X+a[1]*Q;y=Y+b[0]*Q
            line([(x,y),(x+Q,y)],INK,12)
    for p,label in ((zero,'A'),(finish,'B'),*zip(markers,'123')):
        x,y=center(p)
        endpoint=label in 'AB'
        ell(x,y,34,INK if endpoint else IVORY,INK,4)
        text(x,y,label,34,'bold',IVORY if endpoint else INK,'mm')
def render(show):
    global im,d
    im=Image.new('RGB',(W*S,H*S),IVORY);d=ImageDraw.Draw(im)
    rect(65,55,294,103,SAFE,rad=5)
    text(180,79,'ONE-MINUTE MAZE',20,'bold',INK,'mm')
    text(1015,68,'02 / 02' if show else '01 / 02',24,'mono',INK,'rt')
    line([(65,127),(1015,127)],width=3)
    text(65,178,'THE DETOUR',121,'display')
    text(68,326,'SOLUTION' if show else 'Find the shortest route from A to B.',34, 'bold')
    if show:text(1014,329,'10 MOVES',28,'mono',INK,'rt')
    draw_grid(show)
    line([(65,1059),(1015,1059)],width=3)
    if show:
        text(68,1105,'A, then 1, 2, 3 and B',36,'bold')
        text(68,1168,'Exactly four paths obey the rules.',28)
        text(68,1213,'The other three all take 12 moves.',28)
    else:
        text(68,1105,'Visit 1, 2 and 3 in order.',34,'bold')
        text(68,1161,'Move up, down, left or right. Never revisit a square.',28)
        text(68,1206,'The thick black lines are walls.',28)
        text(1015,1270,'SWIPE FOR ANSWER',22,'bold',INK,'rt')
    im.resize((W,H),Image.Resampling.LANCZOS).save(WORK/('02.jpg' if show else '01.jpg'),quality=94,optimize=True,subsampling=0)
for step in (False,True):render(step)
labels='AB'
print('Valid paths:',Counter(len(p)-1 for p in paths))
print('Unique optimum (1-based row/column):',[(r+1,c+1) for r,c in win])
print('Move sequence: D R U R D D L D R R')
