"""Draws the cards (assets/cards) and the red cloth of the market (assets/textures), all in the same style.

Usage, from the folder of the project: python tools/cards/make_cards.py
It needs Pillow and numpy, and Microsoft Edge for the pictures drawn here (Citizen, Bridge, Draw 3 and Expand).

New card: put card_<id>.png in tools/cards/originals, 1050 x 1300 pixels, with the color of the card in the upper third
and the picture below it, on white. The name is the id of the card in lowercase. It takes about two minutes.
"""
import os,subprocess,tempfile
import numpy as np
from PIL import Image,ImageDraw,ImageFilter,ImageChops
ORIGINALS=os.path.join(os.path.dirname(os.path.abspath(__file__)),'originals'); T=tempfile.mkdtemp(prefix='cards-'); EDGE=r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
W,H=840,1040; HEAD=int(H*.415); rng=np.random.default_rng(7)
def blur_noise(w,h,rx,ry,wrap=False):
    n=rng.standard_normal((h,w)); fy=np.fft.fftfreq(h)[:,None]; fx=np.fft.fftfreq(w)[None,:]
    n=np.fft.ifft2(np.fft.fft2(n)*np.exp(-2*np.pi**2*((fx*rx)**2+(fy*ry)**2))).real   # periodic: it can be tiled
    return n/n.std()
# ---- fabric for the market, tileable ----
def fabric():
    N=384; P=6; y,x=np.mgrid[0:N,0:N]
    warp=np.abs(np.sin(np.pi*(x+.5)/P*1.0)); weft=np.abs(np.sin(np.pi*(y+.5)/P))
    over=((x//P+y//P)%2==0)                                  # plain weave: threads go over and under
    along=np.where(over,np.abs(np.sin(np.pi*(y+.5)/P)),np.abs(np.sin(np.pi*(x+.5)/P)))
    across=np.where(over,warp,weft)
    thread=.55*across**.7+.45*along**.6
    fibres=np.where(over,blur_noise(N,N,.6,5),blur_noise(N,N,5,.6))
    slub=np.where(over,np.repeat(rng.standard_normal((1,N//P)),P,1).repeat(N,0),np.repeat(rng.standard_normal((N//P,1)),P,0).repeat(N,1))
    # damask: flowers woven in the cloth, that catch the light in another way
    m=np.zeros((N,N))
    for cx,cy in((0,0),(N/2,N/2)):
        dx=(x-cx+N/2)%N-N/2; dy=(y-cy+N/2)%N-N/2; r=np.hypot(dx,dy); a=np.arctan2(dy,dx)
        petals=r-(46+22*np.cos(6*a)); ring=np.abs(r-86-5*np.cos(12*a))-4; core=r-13
        m=np.maximum(m,((petals<0)&(np.abs(petals+13)>4)&(core>5))|(core<0)|(ring<0))
    m=np.asarray(Image.fromarray((m*255).astype('uint8')).filter(ImageFilter.GaussianBlur(1)))/255
    l=.70+.30*thread+.022*fibres+.02*slub+.018*blur_noise(N,N,30,30)
    l=l*(1+.13*m)
    c=np.array([163,42,42])[None,None]*l[...,None]
    c[...,1:]+=(m*5)[...,None]
    Image.fromarray(c.clip(0,255).astype('uint8')).save('assets/textures/fabric.webp',quality=86,method=6)
# ---- shared card ----
grain=blur_noise(W,H,.7,.7); clouds=blur_noise(W,H,60,60); fibre=blur_noise(W,H,9,.8)+blur_noise(W,H,.8,9)
Y,X=np.mgrid[0:H,0:W]
def hexes():
    im=Image.new('L',(W*2,H*2)); d=ImageDraw.Draw(im); R=62; s=3**.5
    for q in range(-1,22):
        for r in range(-1,24):
            cx,cy=q*1.5*R,(r+(q%2)/2)*s*R
            d.polygon([(cx+R*np.cos(k*np.pi/3),cy+R*np.sin(k*np.pi/3)) for k in range(6)],outline=255,width=5)
    return np.asarray(im.resize((W,H),Image.LANCZOS))/255
HEX=hexes()
def base(color):
    c=np.array(color,float); lum=c@[.3,.59,.11]
    c=c*(.90 if lum>170 else 1.0)                              # white text must be readable on yellow and orange
    out=np.zeros((H,W,3))
    t=Y/HEAD
    light=1.13-.36*t+.10*np.exp(-(((X-W*.3)/(W*.45))**2+((Y-HEAD*.2)/(HEAD*.5))**2))
    weave=.022*np.where((X//3+Y//3)%2,1,-1)
    head=c*(light+weave+.018*grain+.02*clouds)[...,None]+(HEX*13)[...,None]*(1.2-t)[...,None].clip(0,1.2)
    edge=np.minimum(X,W-1-X)/W
    head*=(1-.22*np.exp(-edge*22))[...,None]
    paper=np.array([249,241,222.])*(1+.010*grain+.009*fibre+.016*clouds)[...,None]
    cy=HEAD+(H-HEAD)*.5; rr=np.hypot((X-W/2)/(W*.62),(Y-cy)/((H-HEAD)*.72))
    paper=paper*(1.02-.17*rr.clip(0,1.5)**2.6)[...,None]
    tint=np.exp(-(rr*1.7)**2)*.10; paper=paper*(1-tint[...,None])+(np.array(color)*.55+255*.45)*tint[...,None]
    paper*=(1-.30*np.exp(-(Y-HEAD)/16.).clip(0,1))[...,None]    # shadow of the header
    out=np.where((Y<HEAD)[...,None],head,paper)
    im=Image.fromarray(out.clip(0,255).astype('uint8')).convert('RGB'); d=ImageDraw.Draw(im)
    for k,col in enumerate(['#5e3d0c','#8f6414','#c8962c','#f3d57c','#fff0b8','#e9c25a','#c8962c','#9a6d18','#5e3d0c']): d.rectangle([0,HEAD-9+k*2,W,HEAD-8+k*2],fill=col)
    g=Image.new('RGBA',(W*3,H*3)); e=ImageDraw.Draw(g); cx,yy=W*1.5,HEAD*3
    for r,col in((78,'#5e3d0c'),(70,'#e9c25a'),(52,'#8f6414'),(45,tuple(int(v*.8) for v in color)+(255,))): e.polygon([(cx-r*1.25,yy),(cx,yy-r),(cx+r*1.25,yy),(cx,yy+r)],fill=col)
    e.polygon([(cx-45*1.25,yy),(cx,yy-45),(cx,yy)],fill=tuple(int(v+(255-v)*.45) for v in color)+(255,))
    g=g.resize((W,H),Image.LANCZOS); im.paste(g,(0,0),g); return im
def cut(img):
    """The picture under the header, and the mask of what is not white background"""
    img=img.convert('RGB').resize((1050,1300),Image.LANCZOS) if img.width!=1050 else img.convert('RGB')
    a=img.crop((0,460,1050,1300)); f=a.convert('L').point(lambda v:255 if v>236 else 0)
    f=ImageOps_expand(f); ImageDraw.floodfill(f,(0,0),128); m=f.point(lambda v:0 if v==128 else 255).crop((4,4,1054,844))
    m=m.filter(ImageFilter.MedianFilter(5)); return a,m,m.getbbox()
def ImageOps_expand(f):
    n=Image.new('L',(f.width+8,f.height+8),255); n.paste(f,(4,4)); return n
def card(name,scale=1.0,art=None):
    o=Image.open(f'{ORIGINALS}/card_{name}.png'); color=o.convert('RGB').getpixel((o.width//2,o.height//10))
    im=base(color); a,m,b=cut(art or o)
    a=a.crop(b); m=m.crop(b); top,bottom=HEAD+42,int(H*.925); k=min((bottom-top)/a.height,W*.74/a.width)*scale
    sz=(int(a.width*k),int(a.height*k)); a=a.resize(sz,Image.LANCZOS); m=m.resize(sz,Image.LANCZOS)
    px,py=(W-sz[0])//2,(top+bottom-sz[1])//2
    M=Image.new('L',(W,H)); M.paste(m,(px,py))
    sh=ImageChops.offset(M,10,16).filter(ImageFilter.GaussianBlur(13)).point(lambda v:int(v*.42))
    sh=ImageChops.multiply(sh,Image.fromarray(((Y>HEAD+8)*255).astype('uint8'))); im.paste((74,48,22),(0,0),sh)
    A=Image.new('RGB',(W,H),'white'); A.paste(a.point(lambda v:255 if v>246 else v),(px,py)); mul=ImageChops.multiply(im,A)
    x=np.asarray(A,float); L=x@[.3,.59,.11]; x=x+(x-L[...,None])*.06; x=(x-128)*1.04+128; x*=(1.05-.12*((Y-py)/sz[1]).clip(0,1))[...,None]   # a bit of color, and light from above
    x*=(1+.012*grain)[...,None]; art_=Image.fromarray(x.clip(0,255).astype('uint8'))
    core=M.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.2))
    im=Image.composite(art_,mul,core); im.resize((W//2,H//2),Image.LANCZOS).save(f'assets/cards/card_{name}.webp',quality=88,method=6)   # sharp enough for any screen: a card is about 140 pixels wide
def svg(name,body):
    p=f'{T}/{name}.html'; open(p,'w',encoding='utf-8').write(f'<body style="margin:0;background:#fff"><svg xmlns="http://www.w3.org/2000/svg" width="1050" height="1300" style="display:block">{body}</svg>'); out=f'{T}/{name}.png'
    subprocess.run([EDGE,'--headless=new','--disable-gpu','--no-first-run','--hide-scrollbars','--force-device-scale-factor=1',f'--user-data-dir={T}/prof','--window-size=1050,1500',f'--screenshot={out}','file:///'+p.replace('\\','/')],check=True,stderr=subprocess.DEVNULL,stdout=subprocess.DEVNULL,timeout=50)
    return Image.open(out).crop((0,0,1050,1300))
def grad(i,*s,v=(0,0,0,1)): return f'<linearGradient id="{i}" x1="{v[0]}" y1="{v[1]}" x2="{v[2]}" y2="{v[3]}">'+''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o,c in s)+'</linearGradient>'
def citizen():
    return svg('citizen','<defs>'+grad('b',(0,'#5fb0ea'),(.5,'#2f86cb'),(1,'#1b5c9c'),v=(.1,0,.8,1))+'<radialGradient id="h" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#86c8f5"/><stop offset=".5" stop-color="#3a90d4"/><stop offset="1" stop-color="#1d61a3"/></radialGradient></defs>'
     '<g stroke="#123a66" stroke-width="13" stroke-linejoin="round"><path d="M331 1092C333 960 372 858 424 858H622C676 858 714 960 716 1092C712 1146 335 1146 331 1092z" fill="url(#b)"/><circle cx="523" cy="728" r="112" fill="url(#h)"/></g>'
     '<path d="M448 862L523 962L598 862z" fill="#d9ecfa" stroke="#123a66" stroke-width="10" stroke-linejoin="round"/><path d="M523 962V1122" stroke="#123a66" stroke-width="8" opacity=".6"/><path d="M362 1070C366 985 388 920 414 892" stroke="#a9dafb" stroke-width="13" fill="none" stroke-linecap="round" opacity=".8"/><path d="M446 712C452 676 474 654 502 646" stroke="#d6eefe" stroke-width="13" fill="none" stroke-linecap="round" opacity=".85"/>')
def bridge():
    o='<defs>'+grad('p',(0,'#b9724a'),(.5,'#99552f'),(1,'#7a3f22'),v=(0,0,1,0))+grad('r',(0,'#c98a5a'),(1,'#6e3a1e'))+'</defs><g transform="rotate(-30 525 870)" stroke="#3b1c0c" stroke-linejoin="round">'
    o+=''.join(f'<rect x="{225+i*75}" y="762" width="71" height="216" rx="7" fill="url(#p)" stroke-width="9"/><path d="M{241+i*75} {790+(i*37)%50}v{90+(i*23)%60}M{262+i*75} {800+(i*53)%60}v{70+(i*31)%70}" stroke="#5e2f17" stroke-width="5" stroke-linecap="round" opacity=".7"/><circle cx="{260+i*75}" cy="782" r="6" fill="#3b1c0c" stroke="none"/><circle cx="{260+i*75}" cy="958" r="6" fill="#3b1c0c" stroke="none"/>' for i in range(8))
    for y in(738,966): o+=f'<rect x="205" y="{y}" width="640" height="34" rx="12" fill="url(#r)" stroke-width="9"/>'+f'<path d="M222 {y+10}h600" stroke="#e8b384" stroke-width="5" opacity=".7"/>'+''.join(f'<rect x="{x}" y="{y-14}" width="36" height="60" rx="9" fill="url(#r)" stroke-width="9"/>' for x in(214,507,800))
    return svg('bridge',o+'</g>')
def draw3():
    def c(x,y,a): return f'<g transform="translate({x} {y}) rotate({a} 138 168)"><rect width="276" height="336" rx="34" fill="#fbf4e2" stroke="#1c1c1c" stroke-width="13"/><path d="M6 134V36A30 30 0 0 1 36 6H240A30 30 0 0 1 270 36V134z" fill="url(#d)"/><path d="M4 137H272" stroke="#d9a93a" stroke-width="13"/><rect x="24" y="24" width="228" height="288" rx="18" fill="none" stroke="#d9a93a" stroke-width="4" opacity=".75"/><path d="M138 186l34 44l-34 44l-34 -44z" fill="#d9a93a" stroke="#7a5a14" stroke-width="6"/></g>'
    return svg('draw3','<defs>'+grad('d',(0,'#5a5a5a'),(1,'#232323'))+'</defs>'+c(212,778,-7)+c(346,640,0)+c(470,812,7))
def expand():
    import math
    h=lambda cx,cy,r:' '.join(f'{cx+r*math.cos(k*math.pi/3):.1f},{cy+r*math.sin(k*math.pi/3):.1f}' for k in range(6))
    R=150; s=3**.5; cx,cy=525,880; o='<defs>'+grad('g',(0,'#a5d86a'),(1,'#4f9a3a'))+grad('n',(0,'#e8efff'),(1,'#a9c0f2'))+grad('a',(0,'#5f8df0'),(1,'#1f3f94'))+'</defs>'
    for k in range(6):
        t=math.radians(30+60*k); x,y=cx+s*R*math.cos(t),cy+s*R*math.sin(t)
        o+=f'<polygon points="{h(x,y,R-9)}" fill="url(#n)" stroke="#1f3f94" stroke-width="9" stroke-dasharray="30 18" stroke-linejoin="round"/>'
    o+=f'<polygon points="{h(cx,cy,R-4)}" fill="url(#g)" stroke="#8a5f10" stroke-width="24" stroke-linejoin="round"/><polygon points="{h(cx,cy,R-4)}" fill="none" stroke="#f0c050" stroke-width="13" stroke-linejoin="round"/>'
    for k in range(6): o+=f'<path transform="rotate({30+60*k} {cx} {cy})" d="M{cx+168} {cy-19}h62v-32l74 51l-74 51v-32h-62z" fill="url(#a)" stroke="#102560" stroke-width="9" stroke-linejoin="round"/>'
    return svg('expand',o)
if __name__=='__main__':
    os.makedirs('assets/textures',exist_ok=True); fabric()
    arts={'citizen':citizen(),'bridge':bridge(),'draw_3':draw3(),'expand':expand()}
    names=sorted(f[5:-4] for f in os.listdir(ORIGINALS))
    for n in names: card(n,{'food':.92,'stone':.92,'gold':.98,'wood':.95,'citizen':.93}.get(n,1),arts.get(n))
    print(len(names),'cards')
