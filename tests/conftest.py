import os
from pathlib import Path

import pytest

# Force W&B offline so tests never hit the network
os.environ["WANDB_MODE"] = "offline"
os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"

_CATALOG = Path(__file__).resolve().parents[1] / "data/custom/catalog"
_CATALOG_FILES = ("catalog_metadata.parquet", "item_store_links.parquet")


def pytest_collection_modifyitems(items: list[pytest.Item]) -> None:
    """Skip tests marked ``needs_catalog`` when the gated catalog is not on this machine."""
    if all((_CATALOG / name).is_file() for name in _CATALOG_FILES):
        return
    skip = pytest.mark.skip(reason="needs the gated catalog: Nhat-Quang/VN_Fashion_data")
    for item in items:
        if item.get_closest_marker("needs_catalog"):
            item.add_marker(skip)
