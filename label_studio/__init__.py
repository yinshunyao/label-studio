"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
import importlib.metadata
import re
from pathlib import Path

# Package name
package_name = 'label-studio'


def _version_from_pyproject() -> str | None:
    """Resolve version from repo root when running from source (no pip install)."""
    root = Path(__file__).resolve().parent.parent
    pyproject = root / 'pyproject.toml'
    if not pyproject.is_file():
        return None
    text = pyproject.read_text(encoding='utf-8')
    m = re.search(r'^version\s*=\s*["\']([^"\']+)["\']', text, re.MULTILINE)
    return m.group(1) if m else None


# Package version: installed dist metadata, else pyproject.toml next to this package tree
try:
    __version__ = importlib.metadata.version(package_name)
except importlib.metadata.PackageNotFoundError:
    __version__ = _version_from_pyproject() or '0.0.0+source'

# pypi info
__latest_version__ = None
__current_version_is_outdated__ = False
__latest_version_upload_time__ = None
__latest_version_check_time__ = None
