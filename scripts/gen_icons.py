#!/usr/bin/env python3
"""Generate minimal solid PNG icons for the PWA (stdlib only)."""
import struct
import zlib
from pathlib import Path


def write_png(path: Path, width: int, height: int, rgb: tuple[int, int, int]) -> None:
    r, g, b = rgb
    row = b"\0" + bytes([r, g, b] * width)
    raw = row * height

    def chunk(chunk_type: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(chunk_type + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + chunk_type + data + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    compressed = zlib.compress(raw, 9)
    png = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", compressed)
        + chunk(b"IEND", b"")
    )
    path.write_bytes(png)


def main() -> None:
    root = Path(__file__).resolve().parents[1]
    public = root / "public"
    public.mkdir(parents=True, exist_ok=True)
    # Deep indigo accent matching the app theme
    color = (37, 99, 235)
    write_png(public / "icon-192.png", 192, 192, color)
    write_png(public / "icon-512.png", 512, 512, color)
    print("Wrote", public / "icon-192.png", "and", public / "icon-512.png")


if __name__ == "__main__":
    main()
