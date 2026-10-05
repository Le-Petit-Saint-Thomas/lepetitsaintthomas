"""Build-time public model download only. Never run against documents or at request time."""
import hashlib
from pathlib import Path

# Exact revisions used by the synthetic local smoke, not mutable `main` aliases.
MODELS = {
    "docling-project/docling-layout-heron": "8f39ad3c0b4c58e9c2d2c84a38465abf757272d8",
    "docling-project/docling-models": "fc0f2d45e2218ea24bce5045f58a389aed16dc23",
}


def model_digest(root: Path) -> str:
    sha = hashlib.sha256()
    for path in sorted(root.rglob("*")):
        relative = path.relative_to(root)
        if not path.is_file() or any(part.startswith(".") for part in relative.parts):
            continue
        sha.update(str(relative).encode()); sha.update(b"\0")
        with path.open("rb") as source:
            while data := source.read(1024 * 1024): sha.update(data)
    return sha.hexdigest()


if __name__ == "__main__":
    from huggingface_hub import snapshot_download
    root = Path("/opt/models")
    for repository, revision in MODELS.items():
        snapshot_download(repository, revision=revision, local_dir=root / repository.replace("/", "--"))
    Path("/opt/model-digest").write_text(model_digest(root) + "\n")
