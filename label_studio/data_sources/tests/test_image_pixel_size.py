import tempfile
from pathlib import Path

from django.test import SimpleTestCase

from data_sources.image_variants import read_image_pixel_size


class ReadImagePixelSizeTests(SimpleTestCase):
    def test_reads_png_dimensions(self):
        from PIL import Image

        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "sample.png"
            Image.new("RGB", (1280, 720), color="blue").save(path)
            self.assertEqual(read_image_pixel_size(path), (1280, 720))

    def test_returns_none_for_missing_file(self):
        self.assertIsNone(read_image_pixel_size(Path("/nonexistent/file.png")))
