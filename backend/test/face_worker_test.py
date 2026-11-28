import sys
import unittest
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "face"))
from worker import FaceError, FaceModels, decode_image, spoof_crop


class FaceWorkerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.models = FaceModels(Path(__file__).resolve().parents[1] / "models")

    def test_invalid_image(self):
        with self.assertRaisesRegex(FaceError, "JPEG"):
            decode_image(b"not an image")

    def test_image_dimensions_are_bounded(self):
        _, jpeg = cv2.imencode(".jpg", np.zeros((200, 900, 3), dtype=np.uint8))
        with self.assertRaisesRegex(FaceError, "dimensions"):
            decode_image(jpeg.tobytes())

    def test_empty_frame_returns_no_face(self):
        with self.assertRaisesRegex(FaceError, "No face"):
            self.models.inspect(np.full((320, 320, 3), 115, np.uint8))

    def test_minifasnet_crop_shape_and_channel_order(self):
        image = np.full((400, 400, 3), (20, 90, 190), np.uint8)
        crop = spoof_crop(image, (150, 150, 100, 100))
        self.assertEqual(crop.shape, (1, 3, 80, 80))
        np.testing.assert_array_equal(crop[0, :, 40, 40], [20, 90, 190])


if __name__ == "__main__":
    unittest.main()
