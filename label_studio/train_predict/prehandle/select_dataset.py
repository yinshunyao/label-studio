"""
样本图片和标注文件在目录 data/road sign/merge 下
标注文件参考文件 data/road sign/annotations/road0.xml
分类如下
speedlimit
trafficlight
crosswalk
stop
"""
import shutil
import xml.etree.ElementTree as ET
from pathlib import Path

_IMAGE_SUFFIXES = ('.png', '.jpg', '.jpeg', '.webp', '.bmp')


def _parse_voc_annotation(xml_path: Path) -> tuple[set[str], str | None]:
    tree = ET.parse(xml_path)
    root = tree.getroot()
    names: set[str] = set()
    for obj in root.findall('object'):
        el = obj.find('name')
        if el is not None and el.text:
            names.add(el.text.strip())
    fn_el = root.find('filename')
    filename = fn_el.text.strip() if fn_el is not None and fn_el.text else None
    return names, filename


def _resolve_image_path(src_path: Path, xml_path: Path, filename: str | None) -> Path | None:
    fn = filename
    if fn:
        candidate = src_path / fn
        if candidate.is_file():
            return candidate
    stem = xml_path.stem
    for suf in _IMAGE_SUFFIXES:
        candidate = src_path / f'{stem}{suf}'
        if candidate.is_file():
            return candidate
    return None


def select_dataset(src_path, dst_path, select_count=20):
    """
    从 VOC 格式标注目录中选取图片与对应 XML，使每个出现的类别在选中集合中
    至少出现在 ``select_count`` 张不同的图片里（若某类图片不足则全选并尽力而为）。

    :param src_path: 含成对 ``*.xml`` 与同目录图片的源目录（如 merge）
    :param dst_path: 输出目录（不存在则创建）
    :param select_count: 每个类别至少覆盖的图片张数下限
    :return: 复制成功的 (xml_path, image_path) 对列表
    """
    src_path = Path(src_path).resolve()
    dst_path = Path(dst_path).resolve()
    if not src_path.is_dir():
        raise FileNotFoundError(f'src_path is not a directory: {src_path}')

    dst_path.mkdir(parents=True, exist_ok=True)

    xml_files = sorted(src_path.glob('*.xml'), key=lambda p: p.name.lower())
    if not xml_files:
        return []

    # class_name -> list of xml paths that contain at least one object of that class
    class_to_xmls: dict[str, list[Path]] = {}
    xml_meta: dict[Path, str | None] = {}
    for xp in xml_files:
        try:
            names, fn = _parse_voc_annotation(xp)
        except ET.ParseError:
            continue
        xml_meta[xp] = fn
        if not names:
            continue
        for c in names:
            class_to_xmls.setdefault(c, []).append(xp)

    selected_xmls: set[Path] = set()
    for cls in sorted(class_to_xmls.keys()):
        pool = sorted(class_to_xmls[cls], key=lambda p: p.name.lower())
        need = min(select_count, len(pool))
        selected_xmls.update(pool[:need])

    copied: list[tuple[Path, Path]] = []
    for xp in sorted(selected_xmls, key=lambda p: p.name.lower()):
        img = _resolve_image_path(src_path, xp, xml_meta.get(xp))
        if img is None:
            continue
        shutil.copy2(xp, dst_path / xp.name)
        shutil.copy2(img, dst_path / img.name)
        copied.append((xp, img))

    return copied


if __name__ == '__main__':
    src_path = Path('/Users/shunyaoyin/Documents/code/ai-company/ls/data/road sign/merge')
    dst_path = Path('/Users/shunyaoyin/Documents/code/ai-company/ls/data/road sign/merge-select')
    select_count = 20
    pairs = select_dataset(src_path, dst_path, select_count=select_count)
    print(f'copied {len(pairs)} image+xml pairs to {dst_path}')
