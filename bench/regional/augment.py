# DEVELOPMENT-ONLY: builds the augmented hand test sets for the Phase 6 regional benchmark from Google's tfjs-models
# test data (asl_hand.25fps.mp4 frames already extracted to public/zz-devdata/asl/, hands.jpg in stills/).
# Every set is a deterministic transformation of those permitted inputs; nothing else is used.
#   python3 bench/regional/augment.py artifacts/web/public/zz-devdata
import json, os, sys
from PIL import Image, ImageChops, ImageDraw

root = sys.argv[1]
asl = os.path.join(root, "asl")
ref = json.load(open(os.path.join(root, "asl_hand.full.json")))  # Google's reference output, 620x1080 pixels
SX, SY = 360 / 620, 628 / 1080
idx = list(range(0, 325, 5))  # 65 frames
def frame(i): return Image.open(os.path.join(asl, f"f{i + 1:03d}.png")).convert("RGB")
def out(name, k, im):
    d = os.path.join(root, name); os.makedirs(d, exist_ok=True); im.save(os.path.join(d, f"f{k + 1:03d}.png"))
def bbox(i):
    xs = [p[0] * SX for p in ref[i]]; ys = [p[1] * SY for p in ref[i]]
    return min(xs), min(ys), max(xs), max(ys)
meta = {}
for k, i in enumerate(idx):
    im = frame(i); W, H = im.size
    # partial occlusion: grey bar over the top 40% of the reference hand box (fingers)
    x0, y0, x1, y1 = bbox(i); o = im.copy(); ImageDraw.Draw(o).rectangle([x0 - 5, y0 - 5, x1 + 5, y0 + 0.4 * (y1 - y0)], fill=(128, 128, 128)); out("asl-occl", k, o)
    # motion blur proxy: mean of 3 consecutive frames
    a, b, c = frame(max(0, i - 1)), im, frame(min(324, i + 1)); out("asl-blur", k, Image.blend(Image.blend(a, c, 0.5), b, 1 / 3))
    # distance: shrink and centre on a neutral canvas
    for s, name in ((0.5, "asl-scale50"), (0.25, "asl-scale25"), (0.125, "asl-scale12")):
        cv = Image.new("RGB", (W, H), (170, 200, 220)); sm = im.resize((max(1, int(W * s)), max(1, int(H * s)))); cv.paste(sm, ((W - sm.width) // 2, (H - sm.height) // 2)); out(name, k, cv)
    # leave and return: slide right out of frame and back (triangle schedule over 65 frames)
    f = 1 - abs(k - 32) / 32  # 0 -> 1 -> 0
    dx = int(f * W * 1.1); cv = Image.new("RGB", (W, H), (170, 200, 220)); cv.paste(im, (dx, 0)); out("asl-exit", k, cv)
    meta[k] = {"src": i, "exitDx": dx}
# hands crossing: the right image half (one hand) slides left across the other hand (darker pixel wins on white)
hands = Image.open(os.path.join(root, "stills", "hands.jpg")).convert("RGB"); HW, HH = hands.size
L = hands.crop((0, 0, HW // 2, HH)); R = hands.crop((HW // 2, 0, HW, HH))
for k in range(24):
    cv = Image.new("RGB", (HW, HH), (255, 255, 255)); cv.paste(L, (0, 0))
    lay = Image.new("RGB", (HW, HH), (255, 255, 255)); lay.paste(R, (HW // 2 - int(k / 23 * HW // 2), 0))
    out("hands-cross", k, ImageChops.darker(cv, lay))
json.dump({"aslFrames": idx, "scale": [SX, SY], "exit": meta}, open(os.path.join(root, "augment-meta.json"), "w"))
print("ok", len(idx))
