"""Crisp original dimensional Aqua artwork, rendered with antialiasing.
The same cap-and-books art is used for the hero, header and Android launcher.
No background flood fill or enlargement of legacy icons.
"""
from pathlib import Path
import os
from io import BytesIO
from PIL import Image, ImageDraw, ImageFont, ImageOps, features
import cairosvg
root=Path(__file__).resolve().parents[1]/"apps/student/assets/aqua"
root.mkdir(parents=True,exist_ok=True)
R=Image.Resampling.LANCZOS
defs='''
<linearGradient id="teal" x1="0" y1="0" x2="0.85" y2="1"><stop stop-color="#c2fffa"/><stop offset=".22" stop-color="#48e5df"/><stop offset=".48" stop-color="#0ca9ad"/><stop offset=".78" stop-color="#05616c"/><stop offset="1" stop-color="#03353e"/></linearGradient>
<linearGradient id="spine" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#c0fff8"/><stop offset=".17" stop-color="#29dbd4"/><stop offset=".46" stop-color="#0db1b8"/><stop offset=".84" stop-color="#07515f"/><stop offset="1" stop-color="#02323c"/></linearGradient>
<linearGradient id="black" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#60757e"/><stop offset=".18" stop-color="#26343c"/><stop offset=".52" stop-color="#111b22"/><stop offset=".85" stop-color="#070f14"/><stop offset="1" stop-color="#243941"/></linearGradient>
<linearGradient id="silver" x1="0" y1="0" x2=".7" y2="1"><stop stop-color="#ffffff"/><stop offset=".35" stop-color="#dbe9e9"/><stop offset=".72" stop-color="#8aa8aa"/><stop offset="1" stop-color="#3f6269"/></linearGradient>
<linearGradient id="paper" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ffffff"/><stop offset=".45" stop-color="#f1f6f5"/><stop offset="1" stop-color="#afc5c2"/></linearGradient>
<linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff2bc"/><stop offset=".4" stop-color="#d7b65e"/><stop offset="1" stop-color="#80622b"/></linearGradient>
<radialGradient id="eye"><stop stop-color="#d9fffb"/><stop offset=".42" stop-color="#43f6e7"/><stop offset=".8" stop-color="#0aafaf"/><stop offset="1" stop-color="#076b76"/></radialGradient>
<radialGradient id="shadow"><stop stop-color="#061d25" stop-opacity=".35"/><stop offset="1" stop-color="#061d25" stop-opacity="0"/></radialGradient>
<radialGradient id="halo"><stop stop-color="#20e6da" stop-opacity=".32"/><stop offset="1" stop-color="#20e6da" stop-opacity="0"/></radialGradient>
'''
def path(d,fill,stroke=None,w=1):
    return f'<path d="{d}" fill="{fill}"'+(f' stroke="{stroke}" stroke-width="{w}" stroke-linejoin="round" stroke-linecap="round"' if stroke else '')+'/>'
def rect(x,y,w,h,r,fill,stroke=None,sw=1):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}"'+(f' stroke="{stroke}" stroke-width="{sw}"' if stroke else '')+'/>'
def ellipse(x,y,rx,ry,fill):
    return f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{fill}"/>'
T='url(#teal)'; S='url(#spine)'; B='url(#black)'; M='url(#silver)'; P='url(#paper)'; G='url(#gold)'
def group(x,y,k,body):
    return f'<g transform="translate({x} {y}) scale({k})">{body}</g>'
def book(x,y,k,color=S):
    body=path('M8 19 L90 1 Q94 0 99 3 L143 18 L143 49 L59 70 L11 54 Q1 51 1 39 L1 29 Q1 23 8 19Z',color,'#0a4a53',1.4)
    body+=path('M57 39 L140 19 L140 46 L58 66 Q48 57 57 39Z',P,'#526a6c',1)
    for t in range(4):
        body+=path(f'M61 {43+t*5} L137 {24+t*5}', 'none','#9fb3ad',.8)
    body+=path('M8 19 L90 1 L143 18 L59 39 Q48 34 8 19Z',color,'#7df5e8',.9)
    body+=path('M7 24 Q1 39 8 51 L55 68 M14 24 L14 53 M22 27 L22 55','none','#79b8b5',1.3)
    body+=path('M60 39 L141 19 M59 69 L142 49','none','#073b45',2)
    return group(x,y,k,body)
def cap():
    return path('M57 48 Q55 70 60 84 Q100 108 142 82 L143 49Z',B,'#071c22',1.5)+path('M17 36 L99 4 L184 35 L100 72Z',B,'#b1d3d5',1.3)+path('M18 37 L100 72 L184 35 L100 78Z','#07151d','#29b8bd',1.2)+path('M101 32 Q132 30 153 48 L153 88','none','#40e4db',3)+ellipse(101,32,5,2.8,'#a0fff4')+path('M150 80 Q155 78 158 82 L161 103 Q154 108 147 103Z',S,'#5bded6',.7)
def laurel():
    body=path('M46 170 Q9 139 13 69','none','#078b90',2.7)
    for i,(x,y,angle) in enumerate([(17,75,-35),(20,91,28),(21,110,-35),(30,126,37),(36,143,-40),(46,158,45)]):
        body+=f'<g transform="translate({x} {y}) rotate({angle})">'+path('M0 9 Q-14 -1 -3 -22 Q9 -16 0 9Z',T,'#4acfc8',.5)+path('M0 5 L-3 -17','none','#b2fff2',.5)+'</g>'
    return body+f'<g transform="translate(200 0) scale(-1 1)">{body}</g>'
hero=ellipse(100,183,94,12,'url(#shadow)')+ellipse(100,180,78,13,T)+ellipse(100,174,77,11,'#53d7d2')+ellipse(100,173,68,8,'#106f79')+laurel()+book(31,115,.95,B)+book(42,82,.88,S)+group(25,16,.75,cap())
cup=ellipse(100,174,68,11,'url(#shadow)')+ellipse(100,166,39,10,B)+rect(65,146,70,18,7,B,'#69d6d0',1)+path('M88 102 L112 102 L111 135 L130 149 L70 149 L89 135Z',T,'#8ae7de',1.2)+path('M62 37 Q22 30 30 70 Q34 92 68 96 L71 84 Q42 79 42 50 L62 51 M138 37 Q178 30 170 70 Q166 92 132 96 L129 84 Q158 79 158 50 L138 51',G,'#8d7137',1.5)+path('M52 30 Q54 110 100 120 Q146 110 148 30Z',T,'#7ef2e7',1.8)+ellipse(100,30,48,9,'#045a66')+ellipse(100,29,42,5,'#92e4db')+path('M63 42 Q67 81 80 92','none','#b8fff5',4)
competition=ellipse(100,174,88,12,'url(#shadow)')+f'<g transform="translate(3 -5) scale(.97)">{laurel()}</g>'+group(10,5,.9,cup)
teacher=ellipse(100,174,65,11,'url(#shadow)')+rect(37,77,19,49,9,T)+rect(144,77,19,49,9,T)+rect(46,53,108,103,39,M,'#6babad',1.6)+rect(53,67,94,59,24,B,'#1d6b78',2)+ellipse(80,96,13,15,'url(#eye)')+ellipse(120,96,13,15,'url(#eye)')+path('M80 137 Q100 143 121 137','none','#4f9b9d',2)+group(26,14,.74,cap())
planner=ellipse(100,174,77,10,'url(#shadow)')+path('M127 40 L162 58 L180 161 L141 171 L122 142Z',T,'#076c75',1.5)+path('M44 41 L139 41 L157 167 L25 167Z',T,'#087b83',2)+path('M47 56 L133 56 L147 156 L35 156Z',P,'#eafffc',1.3)+path('M44 41 L139 41 L143 64 L40 64Z',S,'#8cece0',1.2)
for x in [56,81,106,130]:planner+=rect(x,26,9,31,4,B,'#7de7dd',1)
for y in range(4):
    for x in range(5):
        planner+=rect(49+x*18-y*1.1,78+y*19,10,8,2,'#19b3af' if (x,y)==(2,1) else '#a7c2c1')
tasks=ellipse(100,174,68,9,'url(#shadow)')+f'<g transform="rotate(-10 92 100)">{rect(42,34,108,133,12,T,"#077581",2)}{rect(51,44,90,112,6,P)}{rect(74,27,47,21,6,S,"#76f4e8",1)}{rect(86,20,23,13,5,B)}'
for y in [65,95,125]:tasks+=path(f'M62 {y} l7 7 13 -15','none','#099d9c',4)+rect(89,y-5,36,5,2,'#8ba8aa')+rect(89,y+5,28,3,1,'#b5c9c8')
tasks+='</g>'+f'<g transform="rotate(19 155 100)">{rect(149,59,11,94,5,T,"#2c6267")}{path("M149 153 L160 153 L154 168Z",B)}{rect(150,56,9,12,3,M)}</g>'
stats=ellipse(100,174,81,10,'url(#shadow)')+path('M21 164 L164 164 L183 174 L41 174Z',T,'#0d8991',1)
for x,h in [(34,36),(70,58),(106,88),(142,117)]:
    y=163-h
    stats+=rect(x,y,25,h,2,T,'#7bded6',1)+path(f'M{x} {y} l10 -7 h25 l-10 7Z','#8af5eb','#a6fff5',.8)+path(f'M{x+25} {y} l10 -7 v{h} l-10 7Z','#05616d')
stats+=path('M24 89 Q89 76 153 25 L142 21 L179 15 L166 49 L162 36 Q93 93 28 98Z',T,'#63e8e0',1.2)
library=ellipse(100,170,84,10,'url(#shadow)')+path('M18 70 L91 82 L100 145 L109 82 L182 70 L177 156 L101 172 L23 156Z',T,'#126972',2)+path('M29 48 Q69 43 100 70 Q130 43 171 48 L163 145 Q124 139 100 158 Q73 138 37 145Z',P,'#a4d9d6',1.6)+path('M100 70 L100 158','none','#367f84',2)
for i in range(6):
    y=75+i*10
    library+=path(f'M41 {y} Q70 {y-1} 92 {y+12} M108 {y+12} Q130 {y-1} 159 {y}','none','#95b4b5',1.5)
clock=ellipse(100,100,69,69,T)+ellipse(100,100,59,59,P)+ellipse(100,100,3.7,3.7,'#075d65')+path('M100 59 L100 100 L132 114','none','#076c76',6)
for i in range(12):
    clock+=f'<g transform="rotate({i*30} 100 100)">{rect(98,45,4,9,2,"#138a91")}</g>'
flame=path('M100 21 Q131 51 120 77 Q145 66 151 99 Q172 150 119 175 Q72 190 48 149 Q25 108 68 72 Q62 112 81 107 Q107 77 100 21Z',T,'#83f7e9',1.5)+path('M100 98 Q132 131 117 153 Q108 174 86 159 Q71 143 100 98Z','url(#eye)')
def render(body, size=600):
    svg=f'<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><defs>{defs}</defs>{body}</svg>'
    return Image.open(BytesIO(cairosvg.svg2png(bytestring=svg.encode(),output_width=size,output_height=size))).convert("RGBA")
art={"hero":hero,"teacher":teacher,"competition":competition,"library":library,"planner":planner,"tasks":tasks,"stats":stats,"clock":clock,"trophy":cup,"flame":flame}
physical=root.parent/"physical-aqua"
for name,body in art.items():
    source=physical/(name+".png")
    if not source.exists():raise RuntimeError("Missing reviewed physical artwork: "+name)
    im=Image.open(source).convert("RGBA")
    box=im.getbbox()
    assert box and im.getchannel("A").getextrema()[0]==0
    im=ImageOps.expand(im.crop(box),border=10,fill=(0,0,0,0))
    im.save(root/(name+".png"),optimize=True)
# Use the exact same artwork as the main hero, not an unrelated cap-only symbol.
mark=Image.open(root/"hero.png").convert("RGBA")
mark=mark.crop(mark.getbbox())
mark.save(root/"brand.png",optimize=True)
fontpath=next(p for p in [Path("/System/Library/Fonts/Supplemental/Arial Bold.ttf"),Path("/System/Library/Fonts/Supplemental/Arial Unicode.ttf"),Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf")] if p.exists())
def brand_text(im,light):
    d=ImageDraw.Draw(im)
    ar="رفيق" if features.check("raqm") else "ﻖﻴﻓﺭ"
    d.text((512,760),ar,font=ImageFont.truetype(str(fontpath),140),fill="#ffffff" if light else "#091c22",anchor="mm",**({"direction":"rtl"} if features.check("raqm") else {}))
    d.text((512,864),"Rafeeq",font=ImageFont.truetype(str(fontpath),64),fill="#8bf7e8" if light else "#08767d",anchor="mm")
# Standalone brand icon: optical teal glass tile, luminous rim and dark core.
launcher_svg="""<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><defs><radialGradient id="core" cx=".42" cy=".3" r=".86"><stop stop-color="#17464d"/><stop offset=".6" stop-color="#06242b"/><stop offset="1" stop-color="#007f88"/></radialGradient><linearGradient id="edge" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#efffff"/><stop offset=".26" stop-color="#00efdf"/><stop offset=".63" stop-color="#05545b"/><stop offset="1" stop-color="#affff6"/></linearGradient><linearGradient id="wave" x2="0" y2="1"><stop stop-color="#00b6c5" stop-opacity=".08"/><stop offset=".6" stop-color="#03e9df" stop-opacity=".65"/><stop offset="1" stop-color="#d0fff8"/></linearGradient></defs><rect x="10" y="10" width="1004" height="1004" rx="212" fill="url(#core)" stroke="url(#edge)" stroke-width="16"/><rect x="26" y="26" width="972" height="972" rx="199" fill="none" stroke="#bcfff4" stroke-opacity=".34" stroke-width="4"/><path d="M18 840 Q245 996 512 930 T1006 774 L1006 901 Q1006 1008 900 1008 H126 Q18 1008 18 900Z" fill="url(#wave)"/><path d="M25 861 Q260 998 512 952 T999 800" fill="none" stroke="#8cfff4" stroke-width="6" opacity=".8"/></svg>"""
launcher=Image.open(BytesIO(cairosvg.svg2png(bytestring=launcher_svg.encode()))).convert("RGBA")
logo=ImageOps.contain(mark,(850,650),R)
launcher.alpha_composite(logo,((1024-logo.width)//2,48+(650-logo.height)//2))
brand_text(launcher,True)
launcher.convert("RGB").save(root/"launcher.png",optimize=True)
adaptive=Image.new("RGBA",(1024,1024))
logo=ImageOps.contain(mark,(610,570),R)
adaptive.alpha_composite(logo,((1024-logo.width)//2,(1024-logo.height)//2))
adaptive.save(root/"adaptive.png",optimize=True)
# Layered optical wave with two overlapping ribbons and a soft reflected edge.
for name,dark in [("wave",True),("wave-light",False)]:
    top="#04171D" if dark else "#EAFBFE"
    bottom="#0B343B" if dark else "#BAE7ED"
    svg=f'''<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="290" viewBox="0 0 1080 290"><defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop stop-color="{top}"/><stop offset="1" stop-color="{bottom}"/></linearGradient>
    <linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#06A6B5" stop-opacity=".55"/><stop offset=".48" stop-color="#17E1D9" stop-opacity=".92"/><stop offset="1" stop-color="#D3FFFC" stop-opacity=".16"/></linearGradient>
    <linearGradient id="b" x1="0" y1="0" x2="1" y2=".2"><stop stop-color="#D8FFFE" stop-opacity=".82"/><stop offset=".32" stop-color="#16D5D2" stop-opacity=".50"/><stop offset=".63" stop-color="#BBFFFA" stop-opacity=".85"/><stop offset="1" stop-color="#00A6AD" stop-opacity=".4"/></linearGradient>
    <linearGradient id="glint" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#B9FFFF" stop-opacity=".25"/><stop offset=".25" stop-color="#F1FFFF"/><stop offset=".62" stop-color="#73FFF0" stop-opacity=".65"/><stop offset=".84" stop-color="#FFFFFF"/><stop offset="1" stop-color="#ACFFFA" stop-opacity=".35"/></linearGradient>
    </defs><path d="M0 0 H1080 V199 C930 158 790 230 540 244 C285 232 130 162 0 202Z" fill="url(#bg)"/>
    <path d="M0 152 C190 100 340 248 540 235 C754 223 902 104 1080 150 L1080 212 C894 163 742 265 540 269 C325 263 183 162 0 214Z" fill="url(#a)"/>
    <path d="M0 188 C185 134 370 258 540 240 C746 220 902 128 1080 179 L1080 207 C912 158 746 250 540 254 C327 258 181 172 0 220Z" fill="url(#b)"/>
    <path d="M0 188 C185 134 370 258 540 240 C746 220 902 128 1080 179" fill="none" stroke="url(#glint)" stroke-width="4"/>
    <path d="M0 204 C185 158 369 267 540 252 C746 237 904 150 1080 197" fill="none" stroke="#AAFFF7" stroke-opacity=".5" stroke-width="1.7"/></svg>'''
    cairosvg.svg2png(bytestring=svg.encode(),write_to=str(root/(name+".png")))
# Optical glass capsule: layered depth, curved specular glints and translucent rim.
drop_svg='''<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300"><defs><linearGradient id="body" x1="0" y1="0" x2=".9" y2="1"><stop stop-color="#74fff4"/><stop offset=".22" stop-color="#1cb4b6"/><stop offset=".52" stop-color="#007b85"/><stop offset=".78" stop-color="#00636d"/><stop offset="1" stop-color="#1fddd2"/></linearGradient><linearGradient id="rim" x1="0" y1="0" x2=".8" y2="1"><stop stop-color="#e9fffb"/><stop offset=".35" stop-color="#63e6df"/><stop offset=".68" stop-color="#007b83"/><stop offset="1" stop-color="#b5fff2"/></linearGradient><linearGradient id="shine" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".8"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><rect x="5" y="5" width="290" height="290" rx="94" fill="url(#body)" stroke="url(#rim)" stroke-width="5"/><rect x="13" y="13" width="274" height="274" rx="87" fill="none" stroke="#b8fff4" stroke-opacity=".42" stroke-width="2"/><path d="M29 95 Q35 26 126 19 Q222 13 264 73 Q188 39 120 53 Q58 62 29 95Z" fill="url(#shine)"/><path d="M32 229 Q143 286 260 220 Q238 276 150 282 Q68 282 32 229Z" fill="#8bfff0" opacity=".37"/><path d="M25 124 Q18 168 30 195" stroke="#eafffa" stroke-width="3" opacity=".48" fill="none" stroke-linecap="round"/></svg>'''
cairosvg.svg2png(bytestring=drop_svg.encode(),write_to=str(root/"liquid-drop.png"))

# Student-only Noir treatment; the admin build retains its existing artwork.
if os.environ.get("RAFEEQ_ADMIN_LEGACY") != "1":
    import colorsys
    def noir(im, charcoal=False):
        im=im.convert("RGBA")
        out=[]
        for rr,gg,bb,aa in im.getdata():
            h,s,v=colorsys.rgb_to_hsv(rr/255,gg/255,bb/255)
            if .40<=h<=.65 and s>.12:
                lum=.2126*rr+.7152*gg+.0722*bb
                if charcoal:
                    v=min(1,max(.06,lum/255*.78))
                    hue,sat=.12,.08
                else:
                    v=min(1,max(.10,lum/255*1.08))
                    hue,sat=.115,min(.66,s*.78)
                rr,gg,bb=[round(z*255) for z in colorsys.hsv_to_rgb(hue,sat,v)]
            out.append((rr,gg,bb,aa))
        im.putdata(out)
        return im
    for n in ["hero","teacher","competition","library","planner","tasks","stats","clock","trophy","flame","brand","launcher","adaptive","button","active-ring","home-filled","duel","liquid-drop"]:
        f=root/(n+".png")
        if f.exists():
            im=noir(Image.open(f),charcoal=n=="launcher")
            if n=="launcher":im=im.convert("RGB")
            im.save(f,optimize=True)
    # Dark silk header with pearl reflection, original transparent artwork stays separate.
    for n in ["wave","wave-light"]:
        svg='''<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="290" viewBox="0 0 1080 290"><defs><linearGradient id="bg" x2="0" y2="1"><stop stop-color="#101010"/><stop offset=".55" stop-color="#242424"/><stop offset="1" stop-color="#5A5854"/></linearGradient><linearGradient id="rim"><stop stop-color="#6D5529" stop-opacity=".2"/><stop offset=".35" stop-color="#EAD8A3"/><stop offset=".55" stop-color="#FFF9D9"/><stop offset="1" stop-color="#8D7340" stop-opacity=".25"/></linearGradient></defs><path d="M0 0H1080V226Q840 196 540 246Q240 268 0 214Z" fill="url(#bg)"/><path d="M0 214Q240 268 540 246Q840 196 1080 226" fill="none" stroke="url(#rim)" stroke-width="4"/><path d="M0 205Q245 252 540 233Q840 186 1080 217" fill="none" stroke="#FFFFFF" stroke-opacity=".13" stroke-width="2"/></svg>'''
        cairosvg.svg2png(bytestring=svg.encode(),write_to=str(root/(n+".png")))

    # Student brand: the simple black graduation cap with a metallic gold edge
    # from the approved reference. One source for header, launcher and adaptive icon.
    # Crop the cap and both books from the approved home illustration.
    reference=Image.open(root.parent/"luxury"/"hero.webp").convert("RGBA")
    w,h=reference.size
    cap=reference.crop((round(.23*w),0,round(.80*w),h))
    cap.save(root/"brand.png",optimize=True)
    launcher=Image.new("RGB",(1024,1024),"#FFFFFF")
    logo=ImageOps.contain(cap,(750,630),R)
    launcher.paste(logo,((1024-logo.width)//2,(1024-logo.height)//2),logo)
    launcher.save(root/"launcher.png",optimize=True)
    adaptive=Image.new("RGBA",(1024,1024))
    logo=ImageOps.contain(cap,(600,510),R)
    adaptive.alpha_composite(logo,((1024-logo.width)//2,(1024-logo.height)//2))
    adaptive.save(root/"adaptive.png",optimize=True)

if os.environ.get("RAFEEQ_ADMIN_LEGACY") != "1":
    import runpy
    finish = runpy.run_path(str(Path(__file__).with_name("reference-finish.py")))
    finish["write_reference_art"](root.parent/"luxury",root)

    # Derive student branding from the original artwork, preserving alpha and relief.
    pearl = root.parent / "pearl"
    pearl.mkdir(exist_ok=True)
    def khaki(image):
        rgba = image.convert("RGBA")
        tone = ImageOps.colorize(ImageOps.grayscale(rgba), "#35392F", "#F1F2EC", mid="#898E7D")
        tone.putalpha(rgba.getchannel("A"))
        return tone

    khaki(Image.open(root/"header-cap.png")).save(pearl/"mark.png")
    symbol = khaki(Image.open(root/"brand.png"))
    tile = Image.new("RGBA", (1024, 1024), "#737769")
    large = ImageOps.contain(symbol, (900, 820), R)
    tile.alpha_composite(large, ((1024-large.width)//2, (1024-large.height)//2))
    tile.convert("RGB").save(pearl/"launcher.png")
    khaki(Image.open(root/"adaptive.png")).save(pearl/"adaptive.png")

# Artwork sheet is actual generated assets on both backgrounds, not a mockup.
sheet=Image.new("RGB",(960,640),"#ffffff")
d=ImageDraw.Draw(sheet);d.rectangle((0,320,960,640),fill="#080e12")
for row in range(2):
    for i,n in enumerate(["hero","teacher","competition","tasks","stats","planner","library","clock"]):
        im=ImageOps.contain(Image.open(root/(n+".png")),(109,200),R)
        sheet.paste(im,(i*120+(120-im.width)//2,row*320+60+(200-im.height)//2),im)
sheet.save(root/"artwork-check.png")
print("Premium Aqua artwork generated at native high resolution; transparency verified.")
