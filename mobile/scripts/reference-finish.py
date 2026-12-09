"""Prepare the supplied reference cutouts for light and charcoal surfaces."""
from collections import deque
from math import sqrt, exp
from PIL import Image, ImageFilter, ImageDraw, ImageChops

def finish(source):
    im = Image.open(source).convert("RGBA")
    width, height = im.size
    pixels = im.load()
    pending = deque([(x,y) for x in range(width) for y in (0,height-1)]
                    + [(x,y) for y in range(height) for x in (0,width-1)])
    seen = set()
    while pending:
        x,y = pending.popleft()
        if (x,y) in seen or not (0 <= x < width and 0 <= y < height):
            continue
        seen.add((x,y))
        r,g,b,_ = pixels[x,y]
        if min(r,g,b) < 206 or max(r,g,b)-min(r,g,b) > 25:
            continue
        # Only remove neutral backdrop connected to an edge. Keep enclosed
        # white surfaces such as the robot's enamel and the calendar pages.
        pixels[x,y] = (r,g,b,0)
        pending.extend(((x-1,y),(x+1,y),(x,y-1),(x,y+1)))
    # JPEG/WebP edges are blended against white. Recover their alpha using
    # an adjacent interior colour so charcoal backgrounds do not show a rim.
    alpha = im.getchannel("A")
    interior = alpha.filter(ImageFilter.MinFilter(3))
    for y in range(height):
        for x in range(width):
            r,g,b,a = pixels[x,y]
            if not a or interior.getpixel((x,y)):
                continue
            candidates = [pixels[u,v][:3]
                          for v in range(max(0,y-3),min(height,y+4))
                          for u in range(max(0,x-3),min(width,x+4))
                          if interior.getpixel((u,v))]
            if not candidates:
                continue
            target = (r,g,b)
            def fit(color):
                delta = [255-v for v in color]
                alpha = min(1,sum((255-v)*d for v,d in zip(target,delta))/max(1,sum(d*d for d in delta)))
                error = sum((255-alpha*d-v)**2 for v,d in zip(target,delta))
                return error,alpha
            color = min(candidates,key=lambda c:fit(c)[0])
            error,coverage = fit(color)
            if sqrt(error)<22 and coverage<.98:
                pixels[x,y] = (*color,round(255*coverage))
    for y in range(height):
        for x in range(width):
            r,g,b,a = pixels[x,y]
            if not a or r-g < 5 or g-b < 15:
                continue
            # Lift highlights already present on the gold. Keep its shadows.
            shine = max(0,(g-115)/140) ** 2 * (1-.35*y/height)
            pixels[x,y] = tuple(round(v+(255-v)*shine*.45) for v in (r,g,b))+(a,)
    return im

def write_reference_art(source, output):
    for name in ("teacher","competition","library","planner","tasks","stats","clock","trophy","flame"):
        finish(source/(name+".webp")).save(output/("polished-"+name+".png"))
    finish(source/"header-cap.png").save(output/"header-cap.png")

    # Trim the background ribbons outside the laurel silhouette, keeping
    # both books, the cap and the gold leaves on the original canvas.
    hero = finish(source/"hero.webp")
    mask = Image.new("L",hero.size)
    ImageDraw.Draw(mask).polygon([(34,58),(43,28),(70,13),(71,52),(81,62),(110,61),(111,40),(74,29),(77,19),(151,0),(171,0),(229,18),(231,31),(212,38),(215,58),(235,59),(234,14),(249,17),(269,39),(272,68),(251,98),(237,101),(237,119),(194,122),(64,122),(62,104),(38,92)],fill=255)
    hero.putalpha(ImageChops.multiply(hero.getchannel("A"),mask.filter(ImageFilter.GaussianBlur(.65))))
    hero.save(output/"hero-night.png")

    # A broad highlight on the face and a narrow reflection along the bevel.
    # Bake this small texture once so all controls share the same light source.
    gold = Image.new("RGB",(240,64))
    stops = [(0,(255,242,184)),(.10,(255,215,105)),(.40,(245,187,64)),
             (.55,(237,171,45)),(.88,(219,155,40)),(1,(170,108,25))]
    for y in range(gold.height):
        t = y/(gold.height-1)
        i = next(i for i in range(1,len(stops)) if t<=stops[i][0])
        a,low = stops[i-1]
        b,high = stops[i]
        rgb = [v+(w-v)*(t-a)/(b-a) for v,w in zip(low,high)]
        for x in range(gold.width):
            reflection = .52*exp(-((x/239+.20*t-.23)/.11)**2)
            gold.putpixel((x,y),tuple(round(v+(255-v)*reflection) for v in rgb))
    gold.save(output/"metallic-gold.png")
