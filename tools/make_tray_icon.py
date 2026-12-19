"""Generate app/tray-icon.png (64x64, transparent, gold diamond + teal sparkle)."""
import pathlib
import struct
import zlib

W = H = 64
GOLD = (229, 173, 91)
DARK = (46, 41, 31)
TEAL = (107, 211, 190)
WHITE = (230, 236, 242)

px = [(0, 0, 0, 0)] * (W * H)


def setp(x, y, c):
    if 0 <= x < W and 0 <= y < H:
        px[y * W + x] = c


cx, cy = W // 2, H // 2 + 2
for y in range(H):
    for x in range(W):
        d = abs(x - cx) + abs(y - cy)
        if d <= 21:
            setp(x, y, GOLD + (255,))
        if d <= 12:
            setp(x, y, DARK + (255,))
        if d <= 6:
            setp(x, y, GOLD + (255,))

sx, sy = W - 12, 12
for y in range(H):
    for x in range(W):
        d = abs(x - sx) + abs(y - sy)
        if d <= 7:
            setp(x, y, TEAL + (255,))
        if d <= 3:
            setp(x, y, WHITE + (255,))

raw = b''.join(b'\x00' + b''.join(struct.pack('4B', *px[y * W + x]) for x in range(W)) for y in range(H))


def chunk(tag, data):
    return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)


png = (b'\x89PNG\r\n\x1a\n'
       + chunk(b'IHDR', struct.pack('>IIBBBBB', W, H, 8, 6, 0, 0, 0))
       + chunk(b'IDAT', zlib.compress(raw, 9))
       + chunk(b'IEND', b''))

out = pathlib.Path(__file__).parent.parent / 'app' / 'tray-icon.png'
out.write_bytes(png)
print('written', out, len(png), 'bytes')
