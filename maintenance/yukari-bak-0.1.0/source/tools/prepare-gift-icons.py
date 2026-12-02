import json
from pathlib import Path
from PIL import Image

project = Path(__file__).resolve().parents[1]
workspace = project.parents[1]
catalog = json.loads((workspace / "apps/gift-catalog.json").read_text(encoding="utf-8-sig"))
source = workspace / "apps/public/catalog-assets/gift-images"
target = project / "mod/art/gifts"
target.mkdir(exist_ok=True)
entries = []
missing = []
for gift in catalog:
    image_path = source / gift["file"]
    entry = {"id": str(gift["id"]), "name": gift.get("trName") or gift["name"], "coins": gift["coins"]}
    if image_path.is_file():
        with Image.open(image_path) as image:
            image = image.convert("RGBA")
            image.thumbnail((96, 96), Image.Resampling.LANCZOS)
            image.save(target / f'{entry["id"]}.png', optimize=True)
        entry["icon"] = f'res://mod/art/gifts/{entry["id"]}.png'
    else:
        missing.append(entry["id"])
    entries.append(entry)
(project / "mod/art/gifts.json").write_text(json.dumps(entries, ensure_ascii=False), encoding="utf-8")
print(json.dumps({"gifts": len(entries), "icons": len(entries)-len(missing), "missing": missing}))
