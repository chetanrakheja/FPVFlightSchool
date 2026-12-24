# Joins screenshots into one picture: sheet.py out.jpg columns width files...
import sys
from PIL import Image
out, n, w, files = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4:]
ims = [Image.open(f) for f in files]; ims = [i.resize((w, i.height * w // i.width)) for i in ims]
h = max(i.height for i in ims); W = Image.new('RGB', ((w + 6) * n, (h + 6) * -(-len(ims) // n)), 'white')
for k, i in enumerate(ims): W.paste(i, ((k % n) * (w + 6), (k // n) * (h + 6)))
W.save(out)
