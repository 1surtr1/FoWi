#!/usr/bin/env python3
"""Build FoWi's transparent UI cobra and opaque-black desktop icons from the approved 1-bit source PNG."""
from __future__ import annotations
import math
import struct
import subprocess
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "assets/brand/cobra-source.png"
PUBLIC_LOGO = ROOT / "public/fowi-cobra-logo.png"
ICON_PNG = ROOT / "build/icons/icon.png"
ICON_ICNS = ROOT / "build/icons/icon.icns"
ICON_ICO = ROOT / "build/icons/icon.ico"
ICONSET = ROOT / "build/icons/icon.iconset"


def parse_chunks(data: bytes):
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError("Source is not a PNG")
    pos = 8
    chunks = []
    while pos < len(data):
        length = struct.unpack(">I", data[pos:pos + 4])[0]
        kind = data[pos + 4:pos + 8]
        payload = data[pos + 8:pos + 8 + length]
        chunks.append((kind, payload))
        pos += 12 + length
        if kind == b"IEND":
            break
    return chunks


def paeth(a: int, b: int, c: int) -> int:
    p = a + b - c
    pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
    return a if pa <= pb and pa <= pc else b if pb <= pc else c


def load_1bit_mask(path: Path):
    chunks = parse_chunks(path.read_bytes())
    ihdr = next(payload for kind, payload in chunks if kind == b"IHDR")
    width, height, depth, colour, compression, filtering, interlace = struct.unpack(">IIBBBBB", ihdr)
    if depth != 1 or colour != 0 or interlace != 0:
        raise ValueError(f"Expected a non-interlaced 1-bit grayscale PNG; got depth={depth}, colour={colour}, interlace={interlace}")
    packed_bytes = (width + 7) // 8
    raw = zlib.decompress(b"".join(payload for kind, payload in chunks if kind == b"IDAT"))
    rows = []
    previous = bytearray(packed_bytes)
    offset = 0
    for _ in range(height):
        filter_type = raw[offset]
        scan = bytearray(raw[offset + 1:offset + 1 + packed_bytes])
        offset += 1 + packed_bytes
        for x in range(packed_bytes):
            left = scan[x - 1] if x else 0
            up = previous[x]
            upper_left = previous[x - 1] if x else 0
            if filter_type == 1:
                scan[x] = (scan[x] + left) & 255
            elif filter_type == 2:
                scan[x] = (scan[x] + up) & 255
            elif filter_type == 3:
                scan[x] = (scan[x] + ((left + up) // 2)) & 255
            elif filter_type == 4:
                scan[x] = (scan[x] + paeth(left, up, upper_left)) & 255
            elif filter_type != 0:
                raise ValueError(f"Unsupported PNG filter {filter_type}")
        rows.append([255 if (scan[x // 8] >> (7 - (x % 8))) & 1 else 0 for x in range(width)])
        previous = scan
    return width, height, rows


def resize_bilinear(mask, src_w, src_h, out_w, out_h):
    out = []
    for y in range(out_h):
        sy = (y + 0.5) * src_h / out_h - 0.5
        y0 = max(0, min(src_h - 1, math.floor(sy)))
        y1 = max(0, min(src_h - 1, y0 + 1))
        fy = max(0.0, min(1.0, sy - math.floor(sy)))
        row = []
        for x in range(out_w):
            sx = (x + 0.5) * src_w / out_w - 0.5
            x0 = max(0, min(src_w - 1, math.floor(sx)))
            x1 = max(0, min(src_w - 1, x0 + 1))
            fx = max(0.0, min(1.0, sx - math.floor(sx)))
            a = mask[y0][x0] * (1 - fx) + mask[y0][x1] * fx
            b = mask[y1][x0] * (1 - fx) + mask[y1][x1] * fx
            row.append(round(a * (1 - fy) + b * fy))
        out.append(row)
    return out


def png_chunk(kind: bytes, payload: bytes) -> bytes:
    return struct.pack(">I", len(payload)) + kind + payload + struct.pack(">I", zlib.crc32(kind + payload) & 0xffffffff)


def save_rgba(path: Path, width: int, height: int, pixels):
    raw = bytearray()
    for row in pixels:
        raw.append(0)
        for r, g, b, a in row:
            raw.extend((r, g, b, a))
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    data = b"\x89PNG\r\n\x1a\n" + png_chunk(b"IHDR", ihdr) + png_chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + png_chunk(b"IEND", b"")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def transparent_logo(mask, width, height):
    return [[(255, 255, 255, alpha) for alpha in row] for row in mask]


def icon_pixels(mask, src_w, src_h, size):
    # Use an 86% logo footprint to leave a consistent black margin around the mark.
    mark = max(1, round(size * 0.86))
    resized = resize_bilinear(mask, src_w, src_h, mark, mark)
    offset = (size - mark) // 2
    canvas = [[(0, 0, 0, 255) for _ in range(size)] for _ in range(size)]
    for y, row in enumerate(resized):
        for x, intensity in enumerate(row):
            # White art over a solid, opaque black field (not a transparency mask).
            canvas[offset + y][offset + x] = (intensity, intensity, intensity, 255)
    return canvas


def write_ico(entries, path: Path):
    header = struct.pack("<HHH", 0, 1, len(entries))
    directory = bytearray()
    payload = bytearray()
    offset = 6 + 16 * len(entries)
    for size, png_data in entries:
        dimension = 0 if size == 256 else size
        directory.extend(struct.pack("<BBBBHHII", dimension, dimension, 0, 0, 1, 32, len(png_data), offset))
        payload.extend(png_data)
        offset += len(png_data)
    path.write_bytes(header + directory + payload)


def main():
    src_w, src_h, mask = load_1bit_mask(SOURCE)
    save_rgba(PUBLIC_LOGO, src_w, src_h, transparent_logo(mask, src_w, src_h))

    icon_size = 1024
    save_rgba(ICON_PNG, icon_size, icon_size, icon_pixels(mask, src_w, src_h, icon_size))

    sizes = [16, 32, 48, 64, 128, 256, 512, 1024]
    rendered = {}
    for size in sizes:
        target = ICONSET / f"icon_{size}x{size}.png"
        save_rgba(target, size, size, icon_pixels(mask, src_w, src_h, size))
        rendered[size] = target.read_bytes()
    # Apple iconset 2x variants.
    for base, double in [(16, 32), (32, 64), (128, 256), (256, 512), (512, 1024)]:
        (ICONSET / f"icon_{base}x{base}@2x.png").write_bytes(rendered[double])
    subprocess.run(["iconutil", "-c", "icns", str(ICONSET), "-o", str(ICON_ICNS)], check=True)
    ico_entries = [(size, rendered[size]) for size in [16, 32, 48, 64, 128, 256]]
    write_ico(ico_entries, ICON_ICO)

    print(f"UI logo: {PUBLIC_LOGO} ({src_w}x{src_h}, transparent alpha)")
    print(f"macOS icon: {ICON_ICNS} (opaque black background, {icon_size}x{icon_size} source)")
    print(f"Windows icon: {ICON_ICO} (opaque black background, 6 PNG resolutions)")


if __name__ == "__main__":
    main()
