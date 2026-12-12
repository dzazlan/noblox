import numpy as np, json
g = np.load('grid.npy')            # maze: True = corridor
MR, MC = g.shape                   # 33 x 35
OX, OZ = 1, 7                      # maze offset inside the final grid
W, H = 84, 50
F = [['#']*W for _ in range(H)]
def S(x,z,c): F[z][x]=c
def rect(x0,z0,x1,z1,c='.'):
    for z in range(z0,z1+1):
        for x in range(x0,x1+1): S(x,z,c)
for r in range(MR):
    for c in range(MC):
        if g[r,c]: S(c+OX, r+OZ, '.')
def m(c,r): return (c+OX, r+OZ)          # maze cell -> final
def px(x,y): return (int((x-8)//12), int((y-58)//12))   # map pixel -> maze cell
def snap(x,y):
    c,r = px(x,y); best=None
    for rr in range(MR):
        for cc in range(MC):
            if g[rr,cc]:
                d=(rr-r)**2+(cc-c)**2
                if best is None or d<best[0]: best=(d,cc,rr)
    return m(best[1],best[2])

# --- fixes around the purple door: stub with cheese behind it
for r in range(17,22):
    for c in (33,34): S(*m(c,r),'#')
S(*m(32,19),'.')                      # keep the long right corridor continuous
S(*m(33,19),'D'); S(*m(34,19),'.')    # purple button-door -> cheese closet
# --- red door closet with the board
S(*m(25,12),'#'); S(*m(26,14),'R')    # closet = (25,13),(25,14)
# --- green door at east end of row 14, portal pad beyond
S(*m(33,14),'G'); S(*m(34,14),'.')
# --- safe zone (spawn)
rect(2,34,22,39,'z')
S(23,35,'.')
# --- yellow door between the row-28 corridor and the row-31 corridor (bottom right)
S(*m(23,30),'Y'); S(*m(23,29),'.'); S(*m(23,31),'.')
for c in range(23,32): S(*m(c,31),'.')
S(*m(24,29),'#'); S(*m(24,30),'#'); S(*m(24,31),'.')
for c in range(24,32): S(*m(c,30),'#')
for z in range(29,33): S(*m(32,z), '#') if z>=29 else None
for c in range(23,33): S(*m(c,32),'#')
# --- STONE HALLWAY (up the stairs): ladder arrival -> hole -> cheese, blue door -> cheese + green button
rect(7,3,37,3)
S(38,3,'B'); rect(39,2,41,4)
# --- EXIT (finish door) at the maze's top-right "gap exit"
S(30,9,'E'); S(31,9,'.')
# --- UNKNOWN ROOM: entry corridor with jumbled code -> keypad door -> lamps room
rect(38,8,44,8); S(45,8,'K'); rect(46,8,47,8); for_z=[S(47,z,'.') for z in range(9,12)]
rect(38,12,53,13)
# --- white door room up the truss (secret – white key)
rect(42,5,45,5); S(46,5,'W'); rect(47,4,49,6)
# --- PARKOUR ROOM (glowing white door from lamps room)
rect(38,16,53,21,'~'); rect(38,17,39,19); rect(52,16,53,21)
for (x,z,k) in [(40,18,'1'),(41,18,'2'),(42,18,'2'),(42,17,'3'),(43,17,'2'),(44,17,'1'),(44,18,'2'),(45,18,'3'),(46,18,'2'),(46,19,'1'),(47,19,'2'),(48,19,'3'),(49,19,'2'),(50,19,'1'),(51,19,'1')]: S(x,z,k)
# --- BROKEN BRIDGE above the maze: blue key | gap (board) | bridge
rect(39,24,53,25); rect(43,24,44,25,'P')
# --- GREY ROOM (grey door left of the stairs top) with wall map; purple door -> button closet
S(6,3,'A'); rect(3,2,5,4); S(2,3,'U'); rect(1,2,1,4)
# --- SPAWN ANNEX behind the large door (opens after the main ending)
S(8,40,'L'); rect(3,41,14,43)
S(8,44,'C'); S(8,45,'.')          # red-cheese door -> red cheese
S(14,44,'Z'); S(14,45,'.')        # ??? door -> portal to the ??? hallway
# --- PURPLE KEY ROOM (reached by touching the red ?): stationary rat
rect(58,25,62,27)
# --- ??? HALLWAY (red carpet, 4 ready-up circles) and BOSS ARENA
rect(57,39,72,40)
rect(58,42,80,48)
# --- SPACE OBBY (zone x56-83, z0-23): floating platforms
rect(58,19,61,21,'o')
for (x,z) in [(60,17),(60,15),(62,15),(63,15),(63,13),(63,12),(65,12),(67,12),(67,10),(67,9),(69,9),(71,9),(71,7),(73,7),(74,7),(76,7),(76,5)]: S(x,z,'o')
rect(75,2,80,4,'o')
# --- GREY MAZE (vents), procedurally carved, seeded
import random
rnd = random.Random(7342)
gx0, gz0, gw, gh = 65, 25, 17, 13          # odd-sized block x65..81, z25..37
cells = [(x,z) for x in range(gx0, gx0+gw, 2) for z in range(gz0, gz0+gh, 2)]
for (x,z) in cells: S(x,z,'.')
seen = {cells[0]}; stack=[cells[0]]
while stack:
    x,z = stack[-1]
    nb=[(x+dx,z+dz) for dx,dz in ((2,0),(-2,0),(0,2),(0,-2)) if (x+dx,z+dz) in cells and (x+dx,z+dz) not in seen]
    if not nb: stack.pop(); continue
    n=rnd.choice(nb); S((x+n[0])//2,(z+n[1])//2,'.'); seen.add(n); stack.append(n)
for _ in range(14):   # loops so the grey rat can be dodged
    x=rnd.randrange(gx0+1,gx0+gw-1); z=rnd.randrange(gz0,gz0+gh)
    if (x-gx0)%2==1 and (z-gz0)%2==0: S(x,z,'.')
rect(72,30,74,32)     # centre room (grey key)
S(73,29,'g')          # grey gate: opens after 6 buttons
for x in (72,74): S(x,29,'#')
for z in range(30,33): S(71,z,'#'); S(75,z,'#')
for x in range(72,75): S(x,33,'#')
S(64,25,'.')          # arrival pad
# repair connectivity of the vents after placing the centre room (never through its walls)
centre_wall = {(x,29) for x in (72,74)} | {(71,z) for z in range(30,33)} | {(75,z) for z in range(30,33)} | {(x,33) for x in range(72,75)}
def in_grey(x,z): return 64<=x<=81 and 25<=z<=37 and not (72<=x<=74 and 30<=z<=32)
while True:
    lab={}; n=0
    for z in range(25,38):
        for x in range(64,82):
            if in_grey(x,z) and F[z][x]=='.' and (x,z) not in lab:
                st=[(x,z)]; lab[(x,z)]=n
                while st:
                    a,b=st.pop()
                    for dx,dz in ((1,0),(-1,0),(0,1),(0,-1)):
                        p=(a+dx,b+dz)
                        if in_grey(*p) and F[p[1]][p[0]]=='.' and p not in lab: lab[p]=n; st.append(p)
                n+=1
    if n<=1: break
    done=False
    for z in range(25,38):
        for x in range(65,81):
            if F[z][x]!='#' or (x,z) in centre_wall or not in_grey(x,z): continue
            for a,b in (((x-1,z),(x+1,z)),((x,z-1),(x,z+1))):
                if a in lab and b in lab and lab[a]!=lab[b]:
                    S(x,z,'.'); done=True; break
            if done: break
        if done: break
    if not done: break
# --- safe zone: only real exits
for z in range(34,40): S(1,z,'#')
rows=[''.join(r) for r in F]
pos = {
 'cheese1': snap(45,78), 'cheese2': snap(120,78), 'cheese3': snap(310,78), 'cheese5': snap(345,350),
 'greenkey': snap(75,82), 'ladder': snap(88,62), 'gap': snap(372,80), 'mouse': snap(200,250),
 'holeA': snap(278,92), 'holeB': snap(120,132), 'holeC': snap(280,208), 'holeD': snap(338,98),
 'screen': snap(262,66),
}
dead=[]
for z in range(25,38):
    for x in range(65,82):
        if F[z][x]=='.' and not (72<=x<=74 and 30<=z<=32):
            n=sum(F[z+dz][x+dx]!='#' for dx,dz in ((1,0),(-1,0),(0,1),(0,-1)))
            if n==1: dead.append((x,z))
pos['greydead']=dead
json.dump({'rows':rows,'pos':pos}, open('ch1.json','w'))
for i,r in enumerate(rows): print(f'{i:2} {r}')
print(pos)
