"""Pack the pinned Rocketbox avatars into the subset used by the street shot.

Run with a source directory containing the five original GLBs (see LICENSE.md).
"""
import json
from pathlib import Path
import struct
import sys

OUT = Path(__file__).resolve().parents[3] / "output/stock-car/assets/velocity/people"
NAMES = ("ethan_casual", "emma_casual", "andre_casual", "mia_smart", "ryan_smart")


def pack(source):
    data = source.read_bytes()
    size = struct.unpack_from("<I", data, 12)[0]
    g = json.loads(data[20:20 + size])
    blob = memoryview(data)[28 + size:]
    packed = bytearray()

    def compact(key, references):
        ids = sorted({obj[field] for obj, field in references})
        index = {old: new for new, old in enumerate(ids)}
        g[key] = [g[key][i] for i in ids]
        for obj, field in references:
            obj[field] = index[obj[field]]

    # Each export starts with the same 80 bones. Keep their original indices.
    rig = g["nodes"][-1]
    assert rig["name"] == "Rig" and rig["children"][-1] == 79
    assert max(g["skins"][0]["joints"]) == 79
    keep = {"Body", "Hair", "Shoes", "Skin_original", "Outfit_original",
            "Skin_tee", "Top_tee", "Trousers"}
    meshes = [n for n in g["nodes"] if n["name"] in keep]
    g["nodes"] = g["nodes"][:80] + meshes + [rig]
    rig["children"] = [*range(80, 80 + len(meshes)), 79]
    g["scenes"][0]["nodes"] = [80 + len(meshes)]
    compact("meshes", [(n, "mesh") for n in meshes])
    accessors = [(g["skins"][0], "inverseBindMatrices")]
    materials = []
    for m in g["meshes"]:
        for key in ("weights", "extras"):
            m.pop(key, None)
        for p in m["primitives"]:
            p.pop("targets", None)
            materials.append((p, "material"))
            accessors.append((p, "indices"))
            accessors.extend((p["attributes"], k) for k in p["attributes"])
    compact("materials", materials)
    textures = []
    for m in g["materials"]:
        for obj in (m, m["pbrMetallicRoughness"]):
            textures.extend((v, "index") for k, v in obj.items() if k.endswith("Texture"))
    compact("textures", textures)
    compact("images", [(t["extensions"]["EXT_texture_webp"], "source") for t in g["textures"]])

    g["animations"] = [a for a in g["animations"] if a["name"] in {"Idle", "Clap", "Cheer", "Wave"}]
    for a in g["animations"]:
        assert all(ch["target"]["node"] < 80 for ch in a["channels"])
        accessors.extend((s, k) for s in a["samplers"] for k in ("input", "output"))
    compact("accessors", accessors)
    compact("bufferViews", [(v, "bufferView") for v in g["images"] + g["accessors"]])
    for v in g["bufferViews"]:
        offset = v.get("byteOffset", 0)
        v["byteOffset"] = len(packed)
        packed.extend(blob[offset:offset + v["byteLength"]])
        packed.extend(b"\0" * (-len(packed) % 4))

    g["buffers"][0]["byteLength"] = len(packed)
    g["asset"]["copyright"] = "Copyright (c) 2020 Microsoft, MIT. See LICENSE.md"
    metadata = json.dumps(g, separators=(",", ":")).encode()
    metadata += b" " * (-len(metadata) % 4)
    header = struct.pack("<4sIII4s", b"glTF", 2, 28 + len(metadata) + len(packed), len(metadata), b"JSON")
    return header + metadata + struct.pack("<I4s", len(packed), b"BIN\0") + packed


if __name__ == "__main__":
    files = [Path(sys.argv[1]) / (name + ".glb") for name in NAMES]
    results = [pack(f) for f in files]
    OUT.mkdir(exist_ok=True, parents=True)
    for file, content in zip(files, results):
        print(file.name, len(content))
        (OUT / file.name).write_bytes(content)
