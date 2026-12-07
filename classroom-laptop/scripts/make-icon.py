# Makes classroom-laptop/assets/icon.ico and icon.png from the school's gold logo (owner, 7 Dec 2026: "the gold is too
# faint, add more depth"; the taskbar showed nothing). A deep gold gradient with a dark rim, transparent background;
# at 16-48 px the ring of small tagline letters is left out (it turned to mush) and the strokes are thickened, so
# "HEC", the book and the swoosh read on light and dark taskbars. The .ico is written by hand (write_ico): 16-128 px
# as 32-bit bitmaps WITH the 1-bit AND mask Windows' shell expects, 256 px as PNG. Pillow's bitmap_format='bmp' leaves
# the mask out, and Windows then drew a blank page on the taskbar and Start menu (1.0.15) while the tray looked fine. Run: python3 classroom-laptop/scripts/make-icon.py  (needs Pillow, numpy, scipy)
import os
REPO=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..')+'/'
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
src=Image.open(REPO+'public/reception-tv/assets/logo-gold.png').convert('RGBA')
a=np.array(src.getchannel('A'))
lab,n=ndimage.label(a>40)
sz=ndimage.sum(np.ones_like(a),lab,range(1,n+1))
keep=np.isin(lab,[i+1 for i,s in enumerate(sz) if s>=5000])
keep=ndimage.binary_dilation(keep,iterations=2)
mark=np.where(keep,a,0).astype('uint8')
def square(arr):
    im=Image.fromarray(arr); bb=im.point(lambda v:255 if v>8 else 0).getbbox(); im=im.crop(bb)
    w,h=im.size; S=int(max(w,h)*1.04); A=Image.new('L',(S,S),0); A.paste(im,((S-w)//2,(S-h)//2)); return A
FULL=square(a); MARK=square(mark)
def gold(alpha, rimpx):
    W,H=alpha.size
    top=(245,185,35); bot=(150,95,0)
    g=np.linspace(0,1,H)[:,None]
    rgb=np.zeros((H,W,3))
    for i in range(3): rgb[:,:,i]=top[i]*(1-g)+bot[i]*g
    body=Image.fromarray(rgb.astype('uint8')).convert('RGBA'); body.putalpha(alpha)
    rim=Image.new('RGBA',(W,H),(80,45,0,0)); rim.putalpha(alpha.filter(ImageFilter.MaxFilter(rimpx)))
    return Image.alpha_composite(rim,body)
def at(size):
    base=MARK if size<=48 else FULL
    work=1024
    al=base.resize((work,work),Image.LANCZOS)
    if size<=48: al=al.filter(ImageFilter.MaxFilter({16:21,24:15,32:11,48:7}[size]))
    return gold(al, 9 if size<=48 else 5).resize((size,size),Image.LANCZOS)
sizes=[16,24,32,48,64,128,256]
imgs={s:at(s) for s in sizes}
out=REPO+'classroom-laptop/assets/'
imgs[256].save(out+'icon.png')
def bmp_entry(im):
    import struct
    w,h=im.size; a=np.asarray(im.convert('RGBA'))
    bgra=a[::-1][:,:,[2,1,0,3]].tobytes()              # bottom-up rows, BGRA
    row=(w+31)//32*4; mask=bytearray(row*h)
    for y in range(h):                                    # 1 = transparent, bottom-up like the colour rows
        for x in range(w):
            if a[h-1-y,x,3]<128: mask[y*row+x//8]|=0x80>>(x%8)
    hdr=struct.pack('<IiiHHIIiiII',40,w,h*2,1,32,0,len(bgra)+len(mask),0,0,0,0)
    return hdr+bgra+bytes(mask)
def write_ico(path,ims):
    import io,struct
    blobs=[]
    for im in ims:
        if im.size[0]>=256: b=io.BytesIO(); im.save(b,'PNG'); blobs.append(b.getvalue())
        else: blobs.append(bmp_entry(im))
    head=struct.pack('<HHH',0,1,len(ims)); off=6+16*len(ims); dirs=b''
    for im,b in zip(ims,blobs):
        w=im.size[0]; dirs+=struct.pack('<BBBBHHII',w%256,w%256,0,0,1,32,len(b),off); off+=len(b)
    open(path,'wb').write(head+dirs+b''.join(blobs))
write_ico(out+'icon.ico',[imgs[s] for s in sizes])
pv=Image.new('RGBA',(620,140),(243,243,243,255)); pv.paste(Image.new('RGBA',(620,70),(32,32,32,255)),(0,70))
x=5
for s in [16,24,32,48]:
    z=imgs[s].resize((s*2,s*2),Image.NEAREST) if s<48 else imgs[s]
    for y in (5,75): pv.paste(z,(x,y),z)
    x+=z.width+15
for s in [64]:
    for y in (3,73): pv.paste(imgs[s],(x,y),imgs[s])
pv.paste(imgs[256].resize((130,130)),(480,5),imgs[256].resize((130,130)))
pv.save(os.environ.get('HEC_ICON_PREVIEW','/tmp/hec-classroom-icon-preview.png'))
