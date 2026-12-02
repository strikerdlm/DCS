"""Fetch and verify the selected public atlas sources. Python standard library only."""

import argparse
import hashlib
from pathlib import Path
import urllib.request

ATLAS = "https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/partof_BP3D_4.0_obj_99.zip"
LOBES = "https://raw.githubusercontent.com/Kevin-Mattheus-Moerman/BodyParts3D/2c83c698788cff57f6317bddcf712e7acfbea7d8/assets/BodyParts3D_data/stl/"
SHA256 = {
    "complete.zip": "1fba9424c85fafa28ccebf939fd4a6b36cce216f51ae5936f790b0419cccee11",
    "FMA38933.stl": "ac5380c7d0b0852a7dc50085c3bc7cafe48b25cb716eded4a515c3fb1af4136a",
    "FMA45958.stl": "278fc8bdc4aa5da6388f670375f524e3e48b540eeed19cbff2f569d815a540c5",
    "FMA45961.stl": "772a1eb100f4eeb4ddba49fb7018520a64347874d1a8693612c43f246f6e3203",
    "FMA7333.stl": "cd168d6c22d10dcb5e8be3ec88e9a97b33a261fc3e8195001daaac32d964a177",
    "FMA7337.stl": "cfb1641ad8443abd6da3919d3f7565f7d119dc740b7cf91d51d17ae9f2f67eda",
    "FMA7370.stl": "d5e0401182d8af9e9b05f4cac7eb4f728598650645370a15eec83ea1598b7e24",
    "FMA7371.stl": "17419dd2f9d837e162286b8545308893a9377e1f410c6e3c6385b45f1a6e90a3",
    "FMA7383.stl": "a12839911dd06f97d21f716d717a207ad0237dc602ce2ad2ad53fbcd402d4673",
}


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def fetch(dest):
    dest.mkdir(parents=True, exist_ok=True)
    for name, wanted in SHA256.items():
        p = dest / name
        if p.exists() and digest(p) == wanted:
            continue
        url = ATLAS if name == "complete.zip" else LOBES + name
        tmp = p.with_suffix(p.suffix + ".part")
        with urllib.request.urlopen(url, timeout=180) as response, tmp.open("wb") as target:
            while chunk := response.read(1024 * 1024):
                target.write(chunk)
        if digest(tmp) != wanted:
            raise ValueError(f"Source hash changed for {name}; recheck the archive version.")
        tmp.replace(p)
    print(f"Verified {len(SHA256)} files")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "directory", type=Path, nargs="?", default=Path(__file__).parent / ".cache" / "atlas"
    )
    fetch(parser.parse_args().directory)
