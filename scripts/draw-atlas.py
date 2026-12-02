"""Create the app's original, decorative atlas and PWA icons."""
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1] / "public"
ROOT.mkdir(exist_ok=True)
random.seed(2)
width, height = 1400, 710
image = Image.new("RGB", (width, height))
pixels = image.load()
for y in range(height):
    for x in range(width):
        glow = math.exp(-((x-1030)**2/(540**2) + (y-350)**2/(410**2)))
        grain = random.randint(-2, 2)
        pixels[x, y] = (8 + int(15*glow) + grain,
                        34 + int(36*glow) + grain,
                        34 + int(27*glow) + grain)
draw = ImageDraw.Draw(image, "RGBA")

for x in range(0, width, 48):
    draw.line((x, 0, x, height), fill=(180, 207, 173, 20))
for y in range(0, height, 48):
    draw.line((0, y, width, y), fill=(180, 207, 173, 20))

coast = []
for degree in range(361):
    angle = math.radians(degree)
    r = 1 + 0.075*math.sin(angle*7) + 0.12*math.sin(angle*3+0.9) + 0.035*math.cos(angle*17)
    coast.append((1025+365*r*math.cos(angle), 377+284*r*math.sin(angle)))
draw.polygon(coast, fill=(52, 103, 80, 95))
draw.line(coast, fill=(163, 185, 135, 145), width=2)
for size in [1.025, 1.055, 1.095]:
    ring = [(1025 +(x-1025)*size, 377 +(y-377)*size) for x, y in coast]
    draw.line(ring, fill=(159, 200, 161, 46), width=1)

for cx, cy, rx, ry, phase in [(870, 190, 147, 85, 0), (1050, 390, 257, 144, 2),
                              (1190, 235, 129, 115, 1), (892, 530, 132, 70, 0),
                              (1210, 520, 121, 79, 3), (670, 582, 94, 31, 2)]:
    for i in range(12):
        size = 1 - i*0.072
        level = []
        for degrees in range(361):
            angle = math.radians(degrees)
            jitter = 1+0.12*math.sin(angle*3+phase+i*0.12)+0.05*math.sin(angle*8+phase)
            level.append((cx+rx*size*jitter*math.cos(angle), cy+ry*size*jitter*math.sin(angle)))
        draw.line(level, fill=(185, 204, 142, 59 if i%3 else 93), width=1)

def dashed(points):
    for (x1, y1), (x2, y2) in zip(points, points[1:]):
        length = math.hypot(x2-x1, y2-y1)
        for i in range(0, math.ceil(length), 14):
            hi = min(i + 8, length)
            draw.line((x1+(x2-x1)*i/length, y1+(y2-y1)*i/length,
                       x1+(x2-x1)*hi/length, y1+(y2-y1)*hi/length),
                      fill=(240, 198, 113, 194), width=2)

path = [(720, 395), (790, 356), (835, 382), (905, 314), (980, 320), (1030, 392),
        (1098, 426), (1173, 369), (1225, 380), (1298, 320)]
dashed(path)
dashed([(835, 382), (838, 449), (881, 499), (971, 510), (1098, 426)])
for x, y in (path[i] for i in (0, 3, 6, 9)):
    draw.ellipse((x-18, y-18, x+18, y+18), fill=(19, 54, 47, 200), outline=(229, 194, 110, 116), width=1)
    draw.polygon([(x, y-9), (x+8, y), (x, y+9), (x-8, y)], fill=(238, 195, 113, 245))

for _ in range(100):
    x, y = random.randrange(750, 1330), random.randrange(138, 620)
    if random.random() < 0.5:
        draw.line([(x-5, y+4), (x, y-4), (x+5, y+4)], fill=(201, 215, 160, 75), width=1)

cx, cy = 1268, 123
for radius in (34, 48):
    draw.ellipse((cx-radius,cy-radius,cx+radius,cy+radius), outline=(224,196,133,112))
for rotation in (0, math.pi/2, math.pi, 3*math.pi/2):
    offsets = [(0,-58), (7,-7), (0,0), (-7,-7)]
    draw.polygon([(cx+x*math.cos(rotation)-y*math.sin(rotation),
                   cy+x*math.sin(rotation)+y*math.cos(rotation)) for x,y in offsets],
                 outline=(235,206,146,210), fill=(233,204,130,100))
draw.text((cx-4, cy-75), "N", fill=(235,206,146,205), font=ImageFont.load_default(size=13))
image.save(ROOT / "atlas.webp", quality=84, method=6)

for size, name, inset in [(192, "icon-192.png", 0), (512, "icon-512.png", 0),
                          (512, "icon-maskable.png", 1)]:
    icon = Image.new("RGB", (size, size), "#102a25")
    draw = ImageDraw.Draw(icon)
    center = size / 2
    radius = size * (0.25 if inset else 0.36)
    draw.ellipse((center-radius, center-radius, center+radius, center+radius),
                 outline="#caa662", width=max(2, size//98))
    strokes = [(0,-0.83), (0.11,-0.23), (0.78,0), (0.11,0.17), (0,0.79),
               (-0.13,0.17), (-0.78,0), (-0.13,-0.23)]
    draw.polygon([(center+x*radius, center+y*radius) for x,y in strokes], fill="#ebc777")
    draw.ellipse((center+radius*0.48-2,center-radius*0.48-2,
                  center+radius*0.48+2,center-radius*0.48+2), fill="#fff0bc")
    icon.save(ROOT / name)
