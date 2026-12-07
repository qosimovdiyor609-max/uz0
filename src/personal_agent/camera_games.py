"""Camera games: color-based invisibility cloak and pose-based virtual clothing.

The browser side owns the webcam (getUserMedia) and sends one JPEG frame at a
time over RPC; this module only decodes, processes and re-encodes a single
frame. No face detection or identity-altering effects are implemented here —
face swap / deepfake is explicitly out of scope.
"""
import base64
import subprocess
import uuid
from pathlib import Path

import numpy as np
import cv2

from .media_knowledge import check_name

GAMES = ('cloak', 'clothing')
# Hue wraps at 0/180 for red, so it needs two ranges; the others are one band each.
COLOR_RANGES = {
    'qizil': [((0, 120, 70), (10, 255, 255)), ((170, 120, 70), (180, 255, 255))],
    'kok': [((94, 80, 2), (126, 255, 255))],
    'yashil': [((36, 80, 40), (86, 255, 255))],
}
MAX_FRAME_BYTES = 2 * 1024 * 1024


def decode_jpeg(data):
    if len(data) > MAX_FRAME_BYTES:
        raise ValueError('Kadr hajmi limitdan oshdi.')
    frame = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
    if frame is None:
        raise ValueError('Kadr o‘qilmadi.')
    return frame


def encode_jpeg(frame, quality=80):
    ok, buf = cv2.imencode('.jpg', frame, [cv2.IMWRITE_JPEG_QUALITY, quality])
    if not ok:
        raise ValueError('Kadr kodlanmadi.')
    return buf.tobytes()


def cloak_mask(frame_bgr, color):
    hsv = cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2HSV)
    mask = np.zeros(hsv.shape[:2], dtype=np.uint8)
    for lower, upper in COLOR_RANGES[color]:
        mask |= cv2.inRange(hsv, np.array(lower, dtype=np.uint8), np.array(upper, dtype=np.uint8))
    kernel = np.ones((5, 5), np.uint8)
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel, iterations=2)
    mask = cv2.dilate(mask, kernel, iterations=1)
    return mask


def apply_cloak(frame_bgr, background_bgr, color):
    mask = cloak_mask(frame_bgr, color)
    inverse = cv2.bitwise_not(mask)
    foreground = cv2.bitwise_and(frame_bgr, frame_bgr, mask=inverse)
    revealed = cv2.bitwise_and(background_bgr, background_bgr, mask=mask)
    return cv2.add(foreground, revealed)


def alpha_composite(base_bgr, overlay_rgba, x0, y0):
    h, w = base_bgr.shape[:2]
    oh, ow = overlay_rgba.shape[:2]
    x1, y1 = max(0, x0), max(0, y0)
    x2, y2 = min(w, x0 + ow), min(h, y0 + oh)
    if x2 <= x1 or y2 <= y1:
        return base_bgr
    ox1, oy1 = x1 - x0, y1 - y0
    region = base_bgr[y1:y2, x1:x2]
    overlay = overlay_rgba[oy1:oy1 + (y2 - y1), ox1:ox1 + (x2 - x1)]
    alpha = overlay[:, :, 3:4].astype(np.float32) / 255.0
    blended = overlay[:, :, :3].astype(np.float32) * alpha + region.astype(np.float32) * (1 - alpha)
    out = base_bgr.copy()
    out[y1:y2, x1:x2] = blended.astype(np.uint8)
    return out


_LEFT_SHOULDER, _RIGHT_SHOULDER, _LEFT_HIP, _RIGHT_HIP = 11, 12, 23, 24
_pose_detector = None


def _pose():
    global _pose_detector
    if _pose_detector is None:
        import mediapipe as mp
        _pose_detector = mp.solutions.pose.Pose(
            static_image_mode=False, model_complexity=0, min_detection_confidence=0.5)
    return _pose_detector


def body_anchor(frame_bgr):
    """Shoulder center, shoulder width and torso height in pixels, or None if no pose found."""
    h, w = frame_bgr.shape[:2]
    rgb = cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2RGB)
    result = _pose().process(rgb)
    if not result.pose_landmarks:
        return None
    lm = result.pose_landmarks.landmark
    left_shoulder, right_shoulder = lm[_LEFT_SHOULDER], lm[_RIGHT_SHOULDER]
    left_hip, right_hip = lm[_LEFT_HIP], lm[_RIGHT_HIP]
    shoulder_y = (left_shoulder.y + right_shoulder.y) / 2 * h
    hip_y = (left_hip.y + right_hip.y) / 2 * h
    center_x = (left_shoulder.x + right_shoulder.x) / 2 * w
    width = abs(right_shoulder.x - left_shoulder.x) * w
    return {'cx': center_x, 'cy': shoulder_y, 'width': max(1.0, width), 'height': max(1.0, hip_y - shoulder_y)}


def overlay_clothing(frame_bgr, clothing_rgba):
    anchor = body_anchor(frame_bgr)
    if anchor is None:
        return frame_bgr
    target_w = max(10, int(anchor['width'] * 2.2))
    aspect = clothing_rgba.shape[0] / clothing_rgba.shape[1]
    target_h = max(10, int(target_w * aspect))
    resized = cv2.resize(clothing_rgba, (target_w, target_h), interpolation=cv2.INTER_AREA)
    x0 = int(anchor['cx'] - target_w / 2)
    y0 = int(anchor['cy'] - target_h * 0.12)
    return alpha_composite(frame_bgr, resized, x0, y0)


def to_rgba(image):
    if image.shape[2] == 3:
        alpha = np.full(image.shape[:2] + (1,), 255, dtype=np.uint8)
        return np.concatenate([image, alpha], axis=2)
    return image


class CameraGames:
    def __init__(self, home):
        self.export_dir = Path(home) / 'data' / 'camera-games'
        self.export_dir.mkdir(parents=True, exist_ok=True)
        self.game = ''
        self.color = 'qizil'
        self.background = None
        self.clothing = None
        self.clothing_name = ''

    def status(self):
        return {'game': self.game, 'color': self.color, 'colors': list(COLOR_RANGES),
                'has_background': self.background is not None, 'clothing': self.clothing_name}

    def select_game(self, game):
        game = str(game or '')
        if game not in ('', *GAMES):
            raise ValueError('Noma’lum o‘yin.')
        self.game = game
        return self.status()

    def set_color(self, color):
        color = str(color or '')
        if color not in COLOR_RANGES:
            raise ValueError('Rangni ro‘yxatdan tanlang.')
        self.color = color
        return self.status()

    def capture_background(self, jpeg_base64):
        self.background = decode_jpeg(base64.b64decode(jpeg_base64))
        return self.status()

    def set_clothing(self, name, image_base64):
        data = base64.b64decode(image_base64)
        if len(data) > MAX_FRAME_BYTES:
            raise ValueError('Kiyim rasmi hajmi limitdan oshdi.')
        image = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_UNCHANGED)
        if image is None or image.ndim != 3 or image.shape[2] not in (3, 4):
            raise ValueError('Kiyim rasmi o‘qilmadi. PNG (shaffof fon) yuklang.')
        self.clothing = to_rgba(image)
        self.clothing_name = check_name(str(name or 'kiyim.png'))
        return self.status()

    def process(self, jpeg_base64):
        frame = decode_jpeg(base64.b64decode(jpeg_base64))
        if self.game == 'cloak':
            if self.background is None:
                raise ValueError('Avval fonni suratga oling.')
            background = self.background
            if background.shape[:2] != frame.shape[:2]:
                background = cv2.resize(background, (frame.shape[1], frame.shape[0]))
            frame = apply_cloak(frame, background, self.color)
        elif self.game == 'clothing':
            if self.clothing is None:
                raise ValueError('Avval kiyim rasmini tanlang.')
            frame = overlay_clothing(frame, self.clothing)
        return base64.b64encode(encode_jpeg(frame)).decode('ascii')

    def save_snapshot(self, jpeg_base64):
        data = base64.b64decode(jpeg_base64)
        if not data.startswith(b'\xff\xd8'):
            raise ValueError('Rasm formatini tekshiring.')
        path = self.export_dir / f'rasm-{uuid.uuid4().hex}.jpg'
        path.write_bytes(data)
        return {'path': str(path)}

    def save_recording(self, webm_base64):
        from .voice_notes import ffmpeg_path  # local: keeps this module importable without google-genai installed

        data = base64.b64decode(webm_base64)
        if len(data) > 200 * 1024 * 1024:
            raise ValueError('Video hajmi limitdan oshdi.')
        path = self.export_dir / f'video-{uuid.uuid4().hex}.mp4'
        process = subprocess.run(
            [ffmpeg_path(), '-hide_banner', '-loglevel', 'error', '-y', '-i', 'pipe:0',
             '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-an', str(path)],
            input=data, capture_output=True, timeout=60)
        if process.returncode or not path.exists():
            raise ValueError('Video MP4 ga aylantirilmadi. ' + process.stderr.decode('utf-8', 'replace')[-200:])
        return {'path': str(path)}
