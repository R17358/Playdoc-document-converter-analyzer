"""Creates realistic sample files for the end-to-end test."""
import io, os, random, sys
import pymupdf
from PIL import Image

out = sys.argv[1]
os.makedirs(out, exist_ok=True)

def pdf(pages, name):
    d = pymupdf.open()
    for i in range(pages):
        d.new_page().insert_text((72, 100), f"{name} page {i+1}", fontsize=18)
    open(f"{out}/{name}.pdf", "wb").write(d.tobytes())

pdf(2, "a"); pdf(3, "b")
rnd = random.Random(3)
im = Image.frombytes("RGB", (1600, 1200), bytes(rnd.getrandbits(8) for _ in range(1600 * 1200 * 3)))
im.save(f"{out}/photo.jpg", quality=95)
open(f"{out}/fake.pdf", "wb").write(b"MZ\x90\x00\x03\x00\x00\x00 this is an executable pretending to be a pdf")
open(f"{out}/text-as.png", "wb").write(b"just some plain text, not a PNG at all")
open(f"{out}/ids.csv", "w").write("id,name\nA-1,Asha\nB-2,Ravi\nC-3,Meera\n")
open(f"{out}/big.pdf", "wb").write(b"%PDF-1.4\n" + os.urandom(52 * 1024 * 1024))
open(f"{out}/note.txt", "w").write("Hello from the end to end test\n")
print("fixtures ok")
