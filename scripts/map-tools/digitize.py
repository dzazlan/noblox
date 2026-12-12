import numpy as np
from PIL import Image
from skimage.morphology import skeletonize, binary_closing, disk
im = np.asarray(Image.open('/mnt/user-data/uploads/c102b54b-image.jpg').convert('RGB')).astype(int)
R,G,B = im[...,0], im[...,1], im[...,2]
yellow = (R>200)&(G>140)&(G<215)&(B<110)
# include orange "CHEESE" boxes and coloured door boxes sitting on corridors as corridor
orange = (R>200)&(G>90)&(G<150)&(B<90)
H,W = yellow.shape
# limit to maze area (left of the gray rooms; below top gray)
maze = np.zeros_like(yellow); maze[55:449, 0:420] = True
mask = (yellow|orange)&maze
mask = binary_closing(mask, disk(3))
sk = skeletonize(mask)
S = 12.0   # pixels per tile
ox, oy = 8, 58
cols = int((420-ox)/S)+1; rows = int((449-oy)/S)+1
grid = np.zeros((rows, cols), bool)
ys, xs = np.nonzero(sk)
def cell(x,y): return int((y-oy)//S), int((x-ox)//S)
pts = set(zip(xs,ys))
for x,y in pts:
    r,c = cell(x,y)
    if 0<=r<rows and 0<=c<cols: grid[r,c]=True
    # 4-connect diagonal transitions
    for dx,dy in ((1,1),(1,-1)):
        if (x+dx,y+dy) in pts:
            r2,c2 = cell(x+dx,y+dy)
            if r2!=r and c2!=c and 0<=r2<rows and 0<=c2<cols and 0<=r<rows and 0<=c<cols:
                grid[r, c2] = True
np.save('/home/claude/mapwork/grid.npy', grid)
print(rows, cols)
for r in range(rows): print(''.join('.' if grid[r,c] else '#' for c in range(cols)))

# ---- reconnect corridors broken by labels: Kruskal over 1-tile gaps, best-covered gaps first
nonwhite = ~((R>225)&(G>225)&(B>225))
def comp_labels(gr):
    lab = -np.ones(gr.shape, int); n=0
    for r in range(rows):
        for c in range(cols):
            if gr[r,c] and lab[r,c]<0:
                st=[(r,c)]; lab[r,c]=n
                while st:
                    a,b=st.pop()
                    for da,db in ((1,0),(-1,0),(0,1),(0,-1)):
                        y,x=a+da,b+db
                        if 0<=y<rows and 0<=x<cols and gr[y,x] and lab[y,x]<0: lab[y,x]=n; st.append((y,x))
                n+=1
    return lab,n
lab,n = comp_labels(grid)
parent=list(range(n))
def find(a):
    while parent[a]!=a: parent[a]=parent[parent[a]]; a=parent[a]
    return a
cands=[]
for r in range(rows):
    for c in range(cols):
        if grid[r,c]: continue
        for (a,b),(d,e) in (((r,c-1),(r,c+1)),((r-1,c),(r+1,c))):
            if 0<=a<rows and 0<=b<cols and 0<=d<rows and 0<=e<cols and grid[a,b] and grid[d,e] and lab[a,b]!=lab[d,e]:
                y0=int(oy+r*S); x0=int(ox+c*S)
                score=nonwhite[y0:y0+int(S), x0:x0+int(S)].mean()
                cands.append((-score,r,c,lab[a,b],lab[d,e]))
cands.sort()
added=0
for s,r,c,p,q in cands:
    if find(p)!=find(q): parent[find(p)]=find(q); grid[r,c]=True; added+=1
lab2,n2=comp_labels(grid)
print('components', n, '->', len(set(lab2[grid])), 'gaps closed', added)
np.save('/home/claude/mapwork/grid.npy', grid)
