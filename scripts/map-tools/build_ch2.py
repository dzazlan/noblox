import random, json
W, H = 60, 46
F = [['#']*W for _ in range(H)]
PROT = set()        # tiles connectivity repair must not carve
LATE=[]
def S(x,z,c): F[z][x]=c
def D(x,z,c): LATE.append((x,z,c))
def rect(x0,z0,x1,z1,c='.'):
    for z in range(z0,z1+1):
        for x in range(x0,x1+1): S(x,z,c)
def room(x0,z0,x1,z1,c='.'):
    """interior x0..x1,z0..z1 with protected wall ring"""
    for z in range(z0-1,z1+2):
        for x in range(x0-1,x1+2):
            if x0<=x<=x1 and z0<=z<=z1: S(x,z,c)
            else: S(x,z,'#'); PROT.add((x,z))
rnd = random.Random(129734)
# ---------------- Emmental maze (x5..43, z11..43 cells on odd coords)
cells=[(x,z) for x in range(5,44,2) for z in range(11,44,2)]
cs=set(cells)
for c in cells: S(*c,'.')
seen={cells[0]}; st=[cells[0]]
while st:
    x,z=st[-1]
    nb=[(x+dx,z+dz) for dx,dz in ((2,0),(-2,0),(0,2),(0,-2)) if (x+dx,z+dz) in cs and (x+dx,z+dz) not in seen]
    if not nb: st.pop(); continue
    n=rnd.choice(nb); S((x+n[0])//2,(z+n[1])//2,'.'); seen.add(n); st.append(n)
for _ in range(70):   # Emmental = lots of loops (holes!)
    x=rnd.randrange(6,43); z=rnd.randrange(11,44)
    if (x%2==0) != (z%2==0): S(x,z,'.')
# ---------------- spawn: L-shaped hallway, walled corner room, window to the secret room
rect(1,1,15,9,'#')
rect(2,2,12,2); rect(2,2,2,8)
room(5,4,9,6); D(7,3,'h')                # spawn walled room (opened by jump-map button)
D(13,2,'w')                              # window -> secret room
room(14,1,18,3)                          # secret room (portal only)
# ladder over the wall -> landing with lever -> lever door into the maze
room(1,11,3,12); D(4,11,'k'); D(5,11,'.')
# ---------------- ventilation zone (rat can't fit) + green lock room
room(28,15,38,17,'v'); D(27,16,'.'); D(26,16,'.')
D(39,16,'G'); room(40,15,42,17)
# ---------------- red lock room behind an A-shaped corridor
for z in range(27,34): S(31,z,'.'); S(35,z,'.')
for x in range(31,36): S(x,30,'.')
for x in range(32,35): S(x,26,'.')
S(31,27,'.'); S(35,27,'.')
D(33,25,'R'); room(32,23,34,24)
# ---------------- yellow lock room = wooden plank room; maze walled room nearby
D(14,29,'.'); D(14,30,'Y'); room(13,31,16,34)
S(21,33,'.'); S(21,34,'.')
D(21,35,'D'); room(20,36,22,38)
for x in range(18,21): D(x,32,'v')       # narrow path right of the yellow room
S(18,31,'.') if False else None

# ---------------- broken road (jumpable gaps) with the green key, across from the yellow room
room(2,14,2,29); D(3,29,'.'); D(4,29,'.')
for z in (18,22,26): D(2,z,'p')
# ---------------- blue lock room = jump map over goo
D(29,39,'B'); D(28,39,'.')
room(30,36,41,42,'~')
rect(30,38,31,40,'.')
for (x,z,k) in [(32,39,'1'),(33,39,'2'),(34,39,'2'),(34,38,'3'),(35,38,'2'),(36,38,'1'),(36,39,'2'),(37,39,'3'),(37,40,'2'),(38,40,'1'),(39,40,'2')]: S(x,z,k)
rect(40,39,41,41,'.')
# ---------------- exit gate (bottom-right)
S(43,43,'.'); S(44,43,'E'); S(45,43,'.'); S(46,43,'.')
# ---------------- keypad room (portal from red room): iron door + vault
room(48,30,53,38); D(54,34,'K'); room(55,32,58,36)
# ---------------- boss chase arena (portal from green room): long winding route with obstacles
rect(48,2,58,4); rect(56,5,58,13); rect(48,14,58,16); rect(48,17,50,26)
for (x,z) in [(51,3),(53,2),(55,4),(57,8),(56,11),(54,15),(52,14),(50,16),(49,20),(50,23)]: S(x,z,'#')
for (x,z,c) in LATE: S(x,z,c); PROT.add((x,z))
# ---------------- connectivity repair inside the maze (never through protected rings)
def comps():
    lab={}; n=0
    for z in range(11,45):
        for x in range(5,45):
            if F[z][x]!='#' and (x,z) not in lab:
                stack=[(x,z)]; lab[(x,z)]=n
                while stack:
                    a,b=stack.pop()
                    for dx,dz in ((1,0),(-1,0),(0,1),(0,-1)):
                        p=(a+dx,b+dz)
                        if 5<=p[0]<=44 and 11<=p[1]<=44 and F[p[1]][p[0]]!='#' and p not in lab: lab[p]=n; stack.append(p)
                n+=1
    return lab,n
while True:
    lab,n=comps()
    if n<=1: break
    done=False
    for z in range(12,44):
        for x in range(6,44):
            if F[z][x]!='#' or (x,z) in PROT: continue
            for a,b in (((x-1,z),(x+1,z)),((x,z-1),(x,z+1))):
                if a in lab and b in lab and lab[a]!=lab[b]:
                    # don't merge into isolated rooms through goo/platforms etc
                    S(x,z,'.'); done=True; break
            if done: break
        if done: break
    if not done: break
rows=[''.join(r) for r in F]
json.dump({'rows':rows}, open('/home/claude/mapwork/ch2.json','w'))
for i,r in enumerate(rows): print(f'{i:2} {r}')
print('components', comps()[1])
