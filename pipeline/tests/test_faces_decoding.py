"""Face input limits, native JPEG reduction and oriented detector coordinates."""
import io
from pathlib import Path
import sys
import unittest
from unittest.mock import MagicMock, Mock, patch

from PIL import Image, ImageOps

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'worker'))
import media_ai_faces as faces


def jpeg(size, orientation=1):
    with Image.new('L', size, 32) as image:
        w, h = size
        image.paste(96, (w // 2, 0, w, h // 2))
        image.paste(160, (0, h // 2, w // 2, h))
        image.paste(224, (w // 2, h // 2, w, h))
        exif = image.getexif()
        exif[274] = orientation
        stream = io.BytesIO()
        image.save(stream, 'JPEG', exif=exif)
        return stream.getvalue()


class FaceDecodingTests(unittest.TestCase):
    def setUp(self):
        # Exercise real Pillow decoding even on the base worker without OpenCV.
        modules = patch.multiple(faces, cv2=Mock(), np=Mock())
        modules.start()
        self.addCleanup(modules.stop)
        faces.np.array.side_effect = lambda image: image
        faces.cv2.cvtColor.side_effect = lambda image, mode: image
        self.detector = faces.FaceDetector(Path(__file__), Path(__file__))
        self.model = self.detector.detector
        self.model.detect.return_value = (None, None)

    def test_limit_applies_to_original_before_jpeg_reduction(self):
        data = jpeg((10_000, 8_800), orientation=6)
        with patch.object(faces, 'draft_jpeg') as draft:
            with self.assertRaisesRegex(faces.PipelineError, 'pixel guard'):
                self.detector.process_image(data, max_image_pixels=80_000_000)
            draft.assert_not_called()
        self.model.detect.assert_not_called()

        decoded = []
        transpose = ImageOps.exif_transpose

        def capture_size(image, **kwargs):
            decoded.append(image.size)
            return transpose(image, **kwargs)

        with patch.object(ImageOps, 'exif_transpose', capture_size):
            self.assertEqual(self.detector.process_image(data), [])
        self.assertEqual(decoded, [(2500, 2200)])
        self.assertEqual([call.args[0] for call in self.model.setInputSize.call_args_list],
                         [(1802, 2048), (563, 640)])

    def test_draft_preserves_all_exif_orientations_and_face_coordinates(self):
        # The JPEG decoder rounds 5206 × 3410 up to 651 × 427. Using that
        # aspect ratio would send 420 pixels on the short side instead of 419.
        corners = [
            (32, 96, 160, 224), (96, 32, 224, 160), (224, 160, 96, 32), (160, 224, 32, 96),
            (32, 160, 96, 224), (160, 32, 224, 96), (224, 96, 160, 32), (96, 224, 32, 160),
        ]
        faces.np.linalg.norm.return_value = 1.0
        feature = MagicMock()
        feature.flatten().astype().__truediv__.return_value = [1.0] + [0.0] * 127
        self.detector.recognizer.feature.return_value = feature
        self.detector.recognizer.alignCrop.return_value = None

        def detect(image):
            w, h = image.size
            self.assertEqual(image.mode, 'RGB')
            self.assertEqual((w, h), (640, 419) if orientation < 5 else (419, 640))
            samples = [(8, 8), (w - 8, 8), (8, h - 8), (w - 8, h - 8)]
            self.assertEqual(tuple(image.getpixel(p)[0] for p in samples), expected)
            return None, [[w / 4, h / 8, w / 2, h / 4] + [0] * 10 + [0.95]]

        self.model.detect.side_effect = detect
        for orientation, expected in enumerate(corners, 1):
            with self.subTest(orientation=orientation):
                result, = self.detector.process_image(jpeg((5206, 3410), orientation), 640)
                self.assertEqual(result['bbox'], [0.25, 0.125, 0.5, 0.25])
                self.assertEqual(len(result['vector']), 128)

    def test_configured_limit_is_inclusive_and_pillow_limit_restored(self):
        data = jpeg((300, 200))
        with patch.object(Image, 'MAX_IMAGE_PIXELS', 20_000):
            self.assertEqual(self.detector.process_image(data, max_image_pixels=60_000), [])
            self.model.setInputSize.assert_called_once_with((300, 200))
            self.assertEqual(Image.MAX_IMAGE_PIXELS, 20_000)
            with self.assertRaisesRegex(faces.PipelineError, 'Failed to decode'):
                self.detector.process_image(b'broken', max_image_pixels=60_000)
            self.assertEqual(Image.MAX_IMAGE_PIXELS, 20_000)

    def test_invalid_limits_and_truncated_jpeg_are_errors(self):
        data = jpeg((5206, 3410))
        for limit in [None, 0, -1, True, float('nan'), 200_000_001]:
            with self.subTest(limit=limit), self.assertRaises(faces.PipelineError):
                self.detector.process_image(data, max_image_pixels=limit)
        with self.assertRaises(OSError):
            self.detector.process_image(data[:len(data) // 2], 640)
        self.model.detect.assert_not_called()

    def test_download_limit_also_applies_to_legacy_sources(self):
        source = Mock(spec=['download'])
        for value in (b'abc', Path(__file__)):
            source.download.return_value = value
            with self.subTest(value=value), self.assertRaisesRegex(faces.PipelineError, 'download limit'):
                faces.load_media_bytes(source, object(), max_bytes=2)
        source.download.return_value = b'ab'
        self.assertEqual(faces.load_media_bytes(source, object(), max_bytes=2), b'ab')
