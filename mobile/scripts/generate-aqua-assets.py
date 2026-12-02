"""Generate the Aqua visual assets from the existing approved artwork.
Original golden assets are left intact. Run before Expo bundling.
"""
from pathlib import Path
from collections import deque
import colorsys, math
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageOps, features

root = Path(__file__).resolve().parents[1] / "apps/student/assets"
out = root / "aqua"
out.mkdir(exist_ok=True)
R = Image.Resampling.LANCZOS

def aqua(im, remove_bg=False):
    im = im.convert("RGBA")
    w,h = im.size
    pix=im.load()
    if remove_bg:
        visited=set(); q=deque()
        def offer(x,y):
            if (x,y) in visited or not (0<=x<w and 0<=y<h):return
            visited.add((x,y))
            r,g,b,a=pix[x,y]
            # Flood only near-white pixels connected to the exterior.
            if a<20 or (min(r,g,b)>209 and max(r,g,b)-min(r,g,b)<43):
                q.append((x,y))
        for x in range(w):offer(x,0);offer(x,h-1)
        for y in range(h):offer(0,y);offer(w-1,y)
        while q:
            x,y=q.popleft(); r,g,b,a=pix[x,y]; pix[x,y]=(r,g,b,0)
            for dx,dy in ((1,0),(-1,0),(0,1),(0,-1)):offer(x+dx,y+dy)
    for y in range(h):
        for x in range(w):
            r,g,b,a=pix[x,y]
            hue,s,v=colorsys.rgb_to_hsv(r/255,g/255,b/255)
            if a and .035<hue<.20 and s>.14:
                mix=min(1,(s-.14)/.27)
                nh=hue+(0.49-hue)*mix
                rgb=colorsys.hsv_to_rgb(nh,min(1,s*1.18),v)
                pix[x,y]=(*[round(c*255) for c in rgb],a)
    return im

for name in ("hero","teacher","competition","library","planner","clock","tasks","stats","trophy","flame"):
    src=root/"luxury"/(name+".webp")
    im=aqua(Image.open(src),True)
    if im.getbbox():im=im.crop(im.getbbox())
    width=720 if name=="hero" else 256
    im.thumbnail((width,width),R)
    if im.width<width:im=im.resize((width,round(im.height*width/im.width)),R)
    # Keep transparent padding even for a tightly cropped silhouette.
    im=ImageOps.expand(im,border=6,fill=(0,0,0,0))
    im.save(out/(name+".png"),optimize=True)

for name in ("nav-active","active-ring","home-filled","duel"):
    src=root/"luxury"/(name+".png")
    if not src.exists() and name=="nav-active":src=root/"luxury"/"active-ring.png"
    aqua(Image.open(src),False).save(out/(name+".png"),optimize=True)

# Single brand graphic reused in every header and launcher. Draw the cap with
# precise geometry rather than reusing an opaque square from the old theme.
cap=Image.new("RGBA",(640,410))
d=ImageDraw.Draw(cap)
d.polygon([(65,128),(318,22),(575,128),(318,235)],fill="#0B3037",outline="#62FFF4",width=9)
d.polygon([(65,128),(318,22),(575,128),(318,190)],fill="#118F98")
d.polygon([(139,178),(318,247),(497,178),(497,269),(318,344),(139,269)],fill="#082A33",outline="#25E8DF",width=8)
d.line([(535,147),(535,321)],fill="#62FFF4",width=12)
d.rounded_rectangle((519,308,551,383),10,fill="#19DCD6",outline="#A3FFF8",width=3)
d.line([(74,128),(318,30),(567,128)],fill="#BCFFF9",width=4)
fontpaths=[Path("/System/Library/Fonts/Supplemental/Arial Bold.ttf"),Path("/System/Library/Fonts/Supplemental/Arial Unicode.ttf"),Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf")]
fontfile=next((p for p in fontpaths if p.exists()),None)
if fontfile is None:raise RuntimeError("Arabic-capable font is required")
brand=Image.new("RGBA",(640,690))
brand.alpha_composite(cap,(0,0))
d=ImageDraw.Draw(brand)
f=ImageFont.truetype(str(fontfile),143)
arabic="رفيق" if features.check("raqm") else "ﻖﻴﻓﺭ"
d.text((320,483),arabic,font=f,fill="#FFFFFF",anchor="mm",**({"direction":"rtl"} if features.check("raqm") else {}))
d.text((320,610),"Rafeeq",font=ImageFont.truetype(str(fontfile),76),fill="#49F5E9",anchor="mm")
brand=brand.crop(brand.getbbox())
brand.save(out/"brand.png",optimize=True)
launcher=Image.new("RGBA",(1024,1024),"#081318")
# Subtle luminous edge, black field and exact same transparent mark.
glow=Image.new("RGBA",launcher.size); gd=ImageDraw.Draw(glow)
gd.rounded_rectangle((48,48,976,976),180,outline="#23EAE3",width=16)
launcher.alpha_composite(glow.filter(ImageFilter.GaussianBlur(26)))
launcher.alpha_composite(glow)
mark=ImageOps.contain(brand,(700,700),R)
launcher.alpha_composite(mark,((1024-mark.width)//2,(1024-mark.height)//2))
launcher.convert("RGB").save(out/"launcher.png",optimize=True)
adaptive=Image.new("RGBA",(1024,1024))
mark=ImageOps.contain(brand,(610,610),R)
adaptive.alpha_composite(mark,((1024-mark.width)//2,(1024-mark.height)//2))
adaptive.save(out/"adaptive.png",optimize=True)

# Header is full-width: the turquoise crest is drawn on transparent pixels
# below the dark upper surface. Its color is identical across all pages.
w,h=1080,290
wave=Image.new("RGBA",(w,h)); px=wave.load()
for x in range(w):
    t=x/(w-1)
    y0=96+115*math.sin(math.pi*t)**1.5
    for y in range(h):
        z=y-y0
        if z<-10:
            shade=int(8+12*y/h)
            px[x,y]=(shade,shade+8,shade+12,255)
        elif z<42:
            strength=max(0,1-abs(z-7)/43)
            alpha=int(255*max(0,min(1,(43-z)/20)))
            px[x,y]=(int(12+45*strength),int(119+135*strength),int(137+110*strength),alpha)
        elif z<75:
            px[x,y]=(18,225,224,int(60*(75-z)/33))
wave.save(out/"wave.png",optimize=True)
for name in ("hero","teacher","competition","library","planner","tasks","stats","brand","adaptive"):
    im=Image.open(out/(name+".png"))
    if im.mode!="RGBA" or im.getchannel("A").getextrema()[0]!=0:
        raise RuntimeError("Expected transparent artwork: "+name)
button=Image.new("RGBA",(512,112)); bp=button.load()
for y in range(112):
    t=y/111
    if t<.38:
        k=t/.38; rgb=tuple(round(a+(b-a)*k) for a,b in zip((143,255,246),(10,231,224)))
    else:
        k=(t-.38)/.62;rgb=tuple(round(a+(b-a)*k) for a,b in zip((10,231,224),(0,153,166)))
    for x in range(512):bp[x,y]=(*rgb,255)
button.save(out/"button.png",optimize=True)
print("Aqua artwork generated and transparency verified.")
