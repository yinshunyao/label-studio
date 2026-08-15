"""产品展示名与品牌（archi / yi），仅从后端环境变量解析。"""

import os

ALLOWED_BRANDS = ("archi", "yi")


def _get_env(name: str) -> str:
    for key in (f"LABEL_STUDIO_{name}", f"HEARTEX_{name}", name):
        value = os.environ.get(key)
        if value is not None:
            return value
    return ""


def infer_product_brand(name: str) -> str:
    text = (name or "").strip()
    if text.lower().startswith("yi") or text.startswith("屹"):
        return "yi"
    return "archi"


def brand_assets_dir() -> str:
    """随代码包发布的品牌 PNG 根目录（archi/、yi/），不依赖外置 STATIC_DIR。"""
    return os.path.join(os.path.dirname(os.path.abspath(__file__)), "brand_assets")


def resolve_product_identity(default_archi_name: str, default_yi_name: str):
    """返回 (product_name, product_brand)。"""
    name_raw = (_get_env("PRODUCT_NAME") or "").strip()
    brand_raw = (_get_env("PRODUCT_BRAND") or "").strip().lower()
    if brand_raw in ALLOWED_BRANDS:
        brand = brand_raw
    elif name_raw:
        brand = infer_product_brand(name_raw)
    else:
        brand = "archi"
    if name_raw:
        name = name_raw
    else:
        name = default_yi_name if brand == "yi" else default_archi_name
    return name, brand
