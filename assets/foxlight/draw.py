"""Foxlight • hand-pixelled sprites. Run with Python 3, no dependencies."""
from pathlib import Path
import zlib, struct
root = Path(__file__).resolve().parent
palette = dict(zip(
    '.#xscw' 'abcd' 'efgh' 'ijkl' 'mnop' 'qrst' 'uvyz' 'ABCD' 'EFGH',
    ('00000000 180f27 342039 5a3850 ffe6ac fffbe1 '
     '753346 b95138 f78a38 ffc64d '
     '673846 995042 c77849 f3ab61 '
     '2d3e50 23615e 47ab68 b4e96e '
     '36324f 585876 8899b1 c8dbe0 '
     '23405c 207e99 44dcd8 c1ffec '
     '502e79 8943b4 da77f7 fcc6fe '
     '6c233e b22e44 f65443 ff9880 '
     '2a1c35 25192f 463047 95614b').split()))
def png(name, pixels):
    target = root / (name + '.png')
    target.parent.mkdir(exist_ok=True)
    def chunk(tag, data):
        return struct.pack('>I',len(data))+tag+data+struct.pack('>I',zlib.crc32(tag+data))
    raw = b''.join(b'\0'+b''.join(bytes.fromhex(palette[c].ljust(8,'f')) for c in row) for row in pixels)
    target.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',len(pixels[0]),len(pixels),8,6,0,0,0))+chunk(b'IDAT',zlib.compress(raw,9))+chunk(b'IEND',b''))

sprites = {}
def sprite(name, art, outline=True):
    rows = art.strip().split()
    assert max(map(len,rows)) <= 16 and len(rows)<=16, name
    pixels = [list(row.ljust(16,'.')) for row in rows] + [list('.'*16) for _ in range(16-len(rows))]
    if outline:
        for y,row in enumerate(pixels):
            for x,c in enumerate(row):
                if c != '.': continue
                if any(0<=x+i<16 and 0<=y+j<16 and pixels[y+j][x+i] not in '.#' for i,j in [(0,1),(0,-1),(1,0),(-1,0)]):
                    row[x]='#'
    sprites[name]=pixels
    png(name,pixels)

sprite('items/crop','''
.
...........kl
.....lk...lkj
......llj.kk
.......kjjk.kl
....ddddijjkkj
...dcwddcdai
..cdccdddbba
..dcdccbcba
..cdcdccaab
...cdbccab
...cddcba
...dcbcba
..dcbaa
..ca
''')
sprite('items/stone','''
.
.
.
.......ppp
......pwppo
.....pwooonn
....pooonmnon
...pooonmmnon
...oonnmnmmonn
..ponnmmmmmnmn
..onnmpoommmmnm
.nnmmpoonnmnnmm
.mmmmonnnmmmmmm
''')
sprite('items/wood','''
.
.
.........hhg
.......hhggfhg
.....hhggffgef
...hhggffggfee
..hccggfggfeef
.hchhhgfgeefef
.chggghfeefef
.hgfccgfefee
.hgfcgfefee
.chgggfeee
..hhgfee
...eee
''')
sprite('items/spark','''
.
........z
.......zy....w
...y...wzv
......zwzy....y
......zwwyv
.....yzwtyyv
...yzzwwwwzzy
..zwwwwwwwwwwz
....vyzwwzyv
.....vywwyv
......vzyv..z
...w...zy
.......yv
.......y
''')

sprite('gear/sword-dawn','''
.
............ppw
...........pwwo
..........pwwpo
.........pwwon
........pwpon
...d...pwpon
...dc.pwpon
....ddston
....bcdro
....hbsdcd
...hf#abdcd
..gf....aa
.dba
.cd
''')
sprite('gear/sword-frost','''
.
.............st
...........stts
..........stwsr
.........stwsr
........stwsrr
.......sttsrq
....o.sttsrq
..p.opstsrq
..opprtprq
....ostopp
....gqoppop
...gf..qo
..gf
.to
''')
sprite('gear/pickaxe','''
.
......pppp
....ppwwppod
...pooonnoddp
..ponm..ngcop
..on...hgnnpo
..n...hgf..po
.....hgf...po
....hgf....on
...hgf.....n
..hgf
.dgf
.gf
''')
sprite('gear/axe','''
.
..........hh
....po...hgf
....oppnhgfw
....nopdgbppw
.....mddcbnopw
.....hgbnonnow
....hgf.mnnopw
...hgf...nopp
..hgf....opw
..gf.....pp
.dgf
.gf
''')

sprite('finds/ore','''
.
.
....t
...tss....ss
..tssrr..stsr
..srrqrn.tsrr
..rqrqnostrrq
...qmponorsq
...pnonnnqqno
..oonnmmtssnmn
..nnmmtssrrqmm
.mnmnnssrrqmmm
.mmmmmmqqmmmm
''')
sprite('finds/rare-ore','''
.
.........d
.....o..dcd
....pon.dccb
...pnnndccbb
...nnmncbba..o
..nonmmmAanpon
..nnwdcmmnnonn
.mmdcdcbmmnndb
.mndcbbammdcba
.mmcbaammdcbaa
..mmAmmmmmAA
''')
sprite('finds/crystal','''
.
........z
.......zwz
......zwwzy
......zyzyv
..z...zyzyv
..wzy.yzyyv.zy
..zyyvyyyvvzyv
...zyvyvyuvzv
...yvuvyuvyvu
....vupzoovu
...ponyvnnmn
..onnmvmnmmmn
..mmmnnmmmmmm
''')
sprite('finds/mushroom','''
.
......DDD
....DCwwCCD
...DwCCCBCBD
..DCCCBDwwCBC
..CBBDCCDCBBC
.DCwwCBBBBCBBC
.CCDCBBAAAABBA
.BBAAhccchhAA
..Affhwwchgf
.....cwcch
....cwwchh
....hcchhg
.....gggg
''')

soil = '''
eeeefffeeefffeee
efffffeefggfffee
ffggffeeeffffeff
efffeeeeeeeefffe
eeeeeeefeeeggeee
eefffeffffeffeee
efggfffgfffeeeff
fffgeeffffeeefff
eeeeeeeeeeefffee
efeeeeefffeeefee
ffffeefggfffeeff
fffeeeeffffeefgg
eeeefeeeeeeeefee
eeefffeeeeeeeeee
eeffgeeefffeeeef
feeeeeefggffeeff
'''
sprite('tiles/soil',soil,False)
sprite('tiles/valley','''
llklkllllkkllkll
kkkkllkkkklllkkk
kjkkkkjjkkkjkkkk
jijkjjijjkijjkkj
iejjiejijjieiiji
eejieefeiieffejf
efigfffgfffeeeif
'''+'\n'.join(soil.split()[7:]),False)
sprite('tiles/rock','''
mmnnnmmmmmnnnmmm
mnnnnnmmmnnnnnmm
nnnnnnmmmmnnmmmn
nnnmmmmmimmmiimm
mmmiimmnmmmmmmmm
immmonnnmmmnnnmi
mmmonnnnmmnnnnmm
nnmmnnmmmmmnnmmn
nnmmmmmiiimmmmmn
mmmmimmnmmmiimmm
miiimmonnnmmmmmm
mmmmmmnnnnmmmonm
mnnnnmmnnmmmnnnm
nnnnmmmmmmimmmmn
nmmmmmiimmnmmimm
mmmiimmmmnmmmimm
''',False)
sprite('tiles/sandstone','''
ffffffffggggggff
fffggggghhhggfff
gggggggggggfffgg
ggggfffffffefffg
ffffffeeefffffff
eeefffffffffefee
ffffffffgggfffff
ffffggggggggffff
fggggghhggfffggg
gggggggffffffffg
gggffffeeeeeffff
fffffeeeffffeeff
ffeeefffffffffff
effffffggggffffe
ffffggggffffffff
ggggfffffffffggg
''',False)

# Letterforms drawn on a 3 × 5 grid.
glyphs=dict(zip('ABCDEFGHIJKLMNOPQRSTUVWXYZ01', '25775 65656 34443 65556 74647 74644 34553 55755 72227 11152 55655 44447 57755 57775 75557 75744 75573 75655 74217 72222 55557 55552 55775 55255 55222 71247 75557 26227'.split()))
canvas=[list('F'*176) for _ in range(192)]
def rect(x,y,w,h,c):
    for row in canvas[y:y+h]:row[x:x+w]=[c]*w
def label(x,y,s,c,scale=1):
    for char in s:
        for dy,line in enumerate(glyphs.get(char,'')):
            for dx in range(3):
                if int(line)&(4>>dx):rect(x+dx*scale,y+dy*scale,scale,scale,c)
        x+=4*scale
def jewel(x,y):
    rect(x-2,y,5,1,'g')
    rect(x,y-2,1,5,'d')
    rect(x,y,1,1,'w')
label(12,10,'FOXLIGHT','c',2)
label(113,13,'FIELD SET  01','h')
rect(12,26,152,1,'G')
jewel(88,26)
for index,(name,pixels) in enumerate(sprites.items()):
    row,col=divmod(index,4)
    x,y=36+33*col,32+39*row
    if not col:
        label(8,y+13,['ITEMS','GEAR','FINDS','TILES'][row],'h')
        rect(8,y+21,18,1,'G')
    rect(x,y,32,32,'E')
    for dy,line in enumerate(pixels):
        for dx,c in enumerate(line):
            if c!='.':rect(x+dx*2,y+dy*2,2,2,c)
png('preview',[[c for c in row for _ in range(5)] for row in canvas for _ in range(5)])
