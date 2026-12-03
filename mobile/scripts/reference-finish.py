"""Prepare the supplied reference cutouts for light and charcoal surfaces."""
from collections import deque
from pathlib import Path
from PIL import Image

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
