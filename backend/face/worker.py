"""Single-process CPU worker. stdin/stdout carry one JSON message per line."""

import base64
import binascii
import hashlib
import json
import os
import sys
from pathlib import Path

# OpenCV checks these limits before allocating the decoded image.
os.environ["OPENCV_IO_MAX_IMAGE_WIDTH"] = "640"
os.environ["OPENCV_IO_MAX_IMAGE_HEIGHT"] = "640"
os.environ["OPENCV_IO_MAX_IMAGE_PIXELS"] = str(640 * 640)
os.environ["OPENBLAS_NUM_THREADS"] = "1"

import cv2
import numpy as np

MAX_JPEG_BYTES = 200 * 1024
cv2.setNumThreads(1)
cv2.ocl.setUseOpenCL(False)


class FaceError(ValueError):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code


def decode_image(raw):
    if not (4 <= len(raw) <= MAX_JPEG_BYTES and raw.startswith(b"\xff\xd8\xff")):
        raise FaceError("invalid_image", "Capture a valid JPEG from the camera.")
    try:
        frame = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR | cv2.IMREAD_IGNORE_ORIENTATION)
    except cv2.error:
        raise FaceError("invalid_image", "Unsupported JPEG format or dimensions.") from None
    if frame is None:
        raise FaceError("invalid_image", "Capture a valid JPEG from the camera.")
    if min(frame.shape[:2]) < 160 or max(frame.shape[:2]) > 640:
        raise FaceError("invalid_image", "Unsupported JPEG dimensions.")
    return frame


def spoof_crop(frame, box):
    height, width = frame.shape[:2]
    x, y, w, h = map(float, box)
    scale = min(2.7, (width - 1) / w, (height - 1) / h)
    crop_w, crop_h = round(w * scale), round(h * scale)
    left = min(max(0, round(x + (w - crop_w) / 2)), width - crop_w)
    top = min(max(0, round(y + (h - crop_h) / 2)), height - crop_h)
    patch = frame[top:top + crop_h, left:left + crop_w]
    # MiniFASNet's reference NumPy ToTensor preserves BGR values in [0, 255].
    return cv2.dnn.blobFromImage(patch, size=(80, 80))


class FaceModels:
    def __init__(self, directory):
        self.detector = cv2.FaceDetectorYN.create(
            str(directory / "face_detection_yunet_2023mar.onnx"), "", (320, 320), 0.72, 0.3, 1000
        )
        self.recognizer = cv2.FaceRecognizerSF.create(
            str(directory / "face_recognition_sface_2021dec_int8.onnx"), ""
        )
        self.spoof = cv2.dnn.readNetFromONNX(str(directory / "minifasnet_v2.onnx"))
        self.spoof.setPreferableBackend(cv2.dnn.DNN_BACKEND_OPENCV)
        self.spoof.setPreferableTarget(cv2.dnn.DNN_TARGET_CPU)
        self.detector.detect(np.zeros((320, 320, 3), np.uint8))
        self.embedding(np.zeros((112, 112, 3), np.uint8))
        self.spoof_logits(np.zeros((1, 3, 80, 80), np.float32))

    def embedding(self, aligned):
        vector = self.recognizer.feature(aligned).reshape(-1)
        norm = np.linalg.norm(vector)
        if vector.size != 128 or not np.isfinite(norm) or norm <= 0:
            raise RuntimeError("Unexpected SFace output")
        return vector / norm

    def spoof_logits(self, blob):
        self.spoof.setInput(blob)
        output = self.spoof.forward().reshape(-1)
        if output.size != 3 or not np.isfinite(output).all():
            raise RuntimeError("Unexpected MiniFASNet output")
        return output

    def inspect(self, frame):
        height, width = frame.shape[:2]
        scale = min(1, 384 / max(width, height))
        small = cv2.resize(frame, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
        self.detector.setInputSize((small.shape[1], small.shape[0]))
        _, faces = self.detector.detect(small)
        if faces is None or len(faces) == 0:
            raise FaceError("no_face", "No face detected. Look toward the camera in good light.")
        if len(faces) != 1:
            raise FaceError("multiple_faces", "Multiple faces detected. Keep one person in view.")
        face = faces[0].copy()
        face[:14] /= scale
        x, y, w, h = face[:4]
        landmarks = face[4:14].reshape(5, 2)
        if (
            min(w, h) < 75 or x < 2 or y < 2 or x + w > width - 2 or y + h > height - 2
            or not np.isfinite(face).all()
            or np.any(landmarks < (x, y)) or np.any(landmarks > (x + w, y + h))
        ):
            raise FaceError("position", "Position your full face inside the guide and move a little closer.")
        eye_axis = landmarks[1] - landmarks[0]
        eye_distance = np.linalg.norm(eye_axis)
        if eye_distance < 20 or abs(eye_axis[1]) > 0.45 * eye_distance:
            raise FaceError("position", "Keep your head level and your eyes and mouth visible.")
        eye_center = (landmarks[0] + landmarks[1]) / 2
        yaw = np.dot(landmarks[2] - eye_center, eye_axis) / (eye_distance ** 2)
        face_gray = cv2.cvtColor(frame[int(y):int(y + h), int(x):int(x + w)], cv2.COLOR_BGR2GRAY)
        if not 38 <= face_gray.mean() <= 240:
            raise FaceError("lighting", "Insufficient lighting or glare. Use even light facing you.")
        normalized_gray = cv2.resize(face_gray, (112, 112))
        if cv2.Laplacian(normalized_gray, cv2.CV_64F).var() < 22:
            raise FaceError("blur", "The face is blurry. Hold still and keep the camera in focus.")
        logits = self.spoof_logits(spoof_crop(frame, face[:4]))
        # The upstream classifier applies softmax, then accepts class 1.
        # Softmax preserves argmax. Retain its native decision at this phase.
        if int(np.argmax(logits)) != 1 or logits[1] <= max(logits[0], logits[2]):
            raise FaceError("liveness", "Liveness verification failed. Capture directly from your camera.")
        aligned = self.recognizer.alignCrop(frame, face)
        return {
            "yaw": float(yaw),
            "embedding": self.embedding(aligned).tolist(),
            "digest": hashlib.sha256(frame).hexdigest(),
        }


def send(result):
    print(json.dumps(result, allow_nan=False, separators=(",", ":")), flush=True)


def main():
    models = FaceModels(Path(sys.argv[1]))
    send({"ready": True})
    for line in sys.stdin:
        try:
            frame = decode_image(base64.b64decode(json.loads(line)["jpeg"], validate=True))
            send({"result": models.inspect(frame)})
        except FaceError as error:
            send({"error": error.code, "message": str(error)})
        except (KeyError, ValueError, binascii.Error, TypeError):
            send({"error": "invalid_image", "message": "Capture a valid JPEG from the camera."})
        except Exception:
            # Do not include inputs or details from native decoders in logs.
            send({"error": "unavailable"})
        finally:
            frame = None
            line = None


if __name__ == "__main__":
    main()
