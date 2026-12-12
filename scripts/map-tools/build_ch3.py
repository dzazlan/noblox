import json
W, H = 56, 42
F = [['#']*W for _ in range(H)]
def S(x,z,c): F[z][x]=c
def rect(x0,z0,x1,z1,c='.'):
    for z in range(z0,z1+1):
        for x in range(x0,x1+1): S(x,z,c)
# ---- start: cheese obstacle course, slide down into the hallway
rect(1,1,3,5,'z'); rect(4,1,12,5,'~')
for (x,z,k) in [(4,3,'1'),(5,3,'2'),(6,3,'3'),(6,2,'2'),(7,2,'3'),(8,2,'2'),(8,3,'1'),(8,4,'2'),(9,4,'3'),(10,4,'2'),(10,3,'1'),(11,3,'2'),(12,3,'1')]: S(x,z,k)
rect(13,1,15,5)
# ---- main hallway + loop
rect(2,10,44,10); rect(44,10,44,26); rect(24,26,44,26); rect(24,19,24,26)
# ---- hole in the wall -> long corridor -> code door 1734 -> blue card room
S(6,11,'v'); S(6,12,'v'); rect(6,13,6,26); S(6,27,'K'); S(6,28,'.'); rect(5,29,8,30)
# path right from the hole (lockers: cheese + board; later cheese 14) and red door to the final cheese
rect(7,13,14,13); S(15,13,'R'); rect(16,12,17,13)
# ---- office area (+ orange door O1 to the red-card room, blue door B1 to the blue room)
S(7,17,'.'); rect(8,15,16,20)
S(17,15,'O'); rect(18,14,20,16); S(21,15,'O')
S(17,20,'B'); rect(18,20,20,22)
# ---- computer 1 opens a closet (cheese 4)
S(7,23,'m'); rect(8,23,9,23)
# ---- second blue door B2 -> gap (board) -> orange card
S(5,22,'B'); rect(4,16,4,22); rect(4,19,4,20,'P')
# ---- orange door O2 next to the keycode door: computers 2 and 3
S(5,26,'O'); rect(2,25,4,27)
# ---- red door inside the keycode room (silver key) -> gap -> cheese 13
S(9,29,'N'); rect(10,28,12,30); rect(11,28,11,30,'P')
# ---- plaza with the cheese-count wall
rect(22,12,28,18); S(24,11,'.')
S(22,15,'.')                       # red-card room exits into the plaza
# toolbox/axe area + pillar to the rafters
rect(22,24,23,24); rect(18,24,21,25)
rect(30,1,36,2)                    # rafters (ladder)
# opening on the right: fire extinguisher lockers, cheese 10 at the far end
rect(29,15,34,15)
# right path (gate opened by repaired computer) -> plank wall -> lockers (key, board, cheese 11)
S(29,13,'q'); rect(30,13,38,13); S(39,13,'X'); rect(40,12,42,14)
# red door R1 on the left of the plank wall path -> fire -> cheese 12
S(37,14,'R'); rect(36,15,38,17); S(37,16,'f')
# glowing door next to the count wall -> path -> teleporter to orbit
S(29,17,'j'); rect(30,17,31,17)
# scripted cheese hallway (isolated)
rect(28,38,42,39)
# space finale (zone x45..55)
rect(46,36,49,39,'o')
for (x,z) in [(48,34),(48,32),(50,32),(51,32),(51,30),(51,29),(51,27),(53,27),(53,25),(53,23),(51,23),(51,21),(51,20),(51,18)]: S(x,z,'o')
rect(48,12,53,16,'o')
rows=[''.join(r) for r in F]
json.dump({'rows':rows}, open('/home/claude/mapwork/ch3.json','w'))
for i,r in enumerate(rows): print(f'{i:2} {r}')
