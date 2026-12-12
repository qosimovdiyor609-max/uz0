import base64
from unittest.mock import Mock

import pytest

np = pytest.importorskip('numpy')
pytest.importorskip('cv2')

from personal_agent import camera_games as games  # noqa: E402


def jpeg_b64(frame):
    return base64.b64encode(games.encode_jpeg(frame)).decode('ascii')


def solid(color_bgr, size=(60, 80)):
    frame = np.zeros((*size, 3), dtype=np.uint8)
    frame[:, :] = color_bgr
    return frame


def test_cloak_mask_detects_the_chosen_color_band():
    red = solid((0, 0, 255))
    mask = games.cloak_mask(red, 'qizil')
    assert mask.mean() > 200  # almost entirely masked
    blue = solid((255, 0, 0))
    assert games.cloak_mask(blue, 'qizil').mean() < 10  # not falsely masked


def test_apply_cloak_reveals_background_only_under_the_colored_region():
    background = solid((10, 20, 30))
    frame = background.copy()
    frame[10:30, 10:30] = (0, 0, 255)  # a red patch, pure BGR red
    result = games.apply_cloak(frame, background, 'qizil')
    assert tuple(result[20, 20]) == (10, 20, 30)  # patch replaced by background
    assert tuple(result[50, 70]) == (10, 20, 30)  # untouched background pixel stays


def test_alpha_composite_blends_half_transparent_overlay_evenly():
    base = solid((0, 0, 0), size=(10, 10))
    overlay = np.zeros((10, 10, 4), dtype=np.uint8)
    overlay[:, :, :3] = (0, 0, 200)
    overlay[:, :, 3] = 128  # ~50% alpha
    out = games.alpha_composite(base, overlay, 0, 0)
    assert 90 <= out[5, 5, 2] <= 110  # roughly half of 200


def test_alpha_composite_ignores_overlay_fully_outside_the_frame():
    base = solid((7, 7, 7), size=(10, 10))
    overlay = np.full((10, 10, 4), 255, dtype=np.uint8)
    out = games.alpha_composite(base, overlay, 100, 100)
    assert np.array_equal(out, base)


def test_overlay_clothing_returns_original_frame_when_no_pose_found(monkeypatch):
    monkeypatch.setattr(games, 'body_anchor', lambda frame: None)
    frame = solid((1, 2, 3))
    clothing = np.full((20, 20, 4), 255, dtype=np.uint8)
    assert np.array_equal(games.overlay_clothing(frame, clothing), frame)


def test_overlay_clothing_places_the_image_at_the_detected_anchor(monkeypatch):
    monkeypatch.setattr(games, 'body_anchor', lambda frame: {'cx': 40, 'cy': 30, 'width': 20, 'height': 20})
    frame = solid((0, 0, 0), size=(80, 100))
    clothing = np.zeros((10, 10, 4), dtype=np.uint8)
    clothing[:, :, :3] = (0, 255, 0)
    clothing[:, :, 3] = 255
    result = games.overlay_clothing(frame, clothing)
    assert tuple(result[30, 40]) == (0, 255, 0)  # clothing visible near the anchor
    assert tuple(result[5, 5]) == (0, 0, 0)       # far corner untouched


def test_to_rgba_adds_an_opaque_alpha_channel_to_a_bgr_image():
    bgr = solid((1, 2, 3), size=(4, 4))
    rgba = games.to_rgba(bgr)
    assert rgba.shape == (4, 4, 4)
    assert (rgba[:, :, 3] == 255).all()


def make_games(tmp_path):
    return games.CameraGames(tmp_path)


def test_select_game_rejects_unknown_names(tmp_path):
    cg = make_games(tmp_path)
    with pytest.raises(ValueError):
        cg.select_game('faceswap')
    assert cg.select_game('cloak')['game'] == 'cloak'
    assert cg.select_game('')['game'] == ''


def test_set_color_rejects_unknown_colors(tmp_path):
    cg = make_games(tmp_path)
    with pytest.raises(ValueError):
        cg.set_color('sariq')
    assert cg.set_color('kok')['color'] == 'kok'


def test_cloak_processing_requires_a_background_first(tmp_path):
    cg = make_games(tmp_path)
    cg.select_game('cloak')
    frame = jpeg_b64(solid((5, 5, 5)))
    with pytest.raises(ValueError, match='fonni suratga'):
        cg.process(frame)
    cg.capture_background(frame)
    assert cg.status()['has_background'] is True
    cg.process(frame)  # no longer raises


def test_clothing_processing_requires_an_image_first(tmp_path):
    cg = make_games(tmp_path)
    cg.select_game('clothing')
    with pytest.raises(ValueError, match='kiyim rasmini'):
        cg.process(jpeg_b64(solid((5, 5, 5))))


def test_set_clothing_rejects_non_image_bytes(tmp_path):
    cg = make_games(tmp_path)
    with pytest.raises(ValueError):
        cg.set_clothing('kofta.png', base64.b64encode(b'not an image').decode('ascii'))


def test_set_clothing_sanitizes_a_path_traversal_name_to_its_basename(tmp_path):
    cg = make_games(tmp_path)
    png = np.zeros((4, 4, 4), dtype=np.uint8)
    ok, buf = __import__('cv2').imencode('.png', png)
    data_b64 = base64.b64encode(buf.tobytes()).decode('ascii')
    status = cg.set_clothing('../../evil.png', data_b64)
    assert status['clothing'] == 'evil.png'


def test_process_returns_untouched_frame_when_no_game_selected(tmp_path):
    cg = make_games(tmp_path)
    frame = jpeg_b64(solid((9, 9, 9)))
    result = cg.process(frame)
    assert isinstance(result, str) and len(result) > 0


def test_save_snapshot_writes_a_jpeg_file_under_the_home(tmp_path):
    cg = make_games(tmp_path)
    frame = jpeg_b64(solid((1, 1, 1)))
    result = cg.save_snapshot(frame)
    path = __import__('pathlib').Path(result['path'])
    assert path.is_file() and path.suffix == '.jpg'
    assert path.parent == tmp_path / 'data' / 'camera-games'


def test_save_snapshot_rejects_non_jpeg_bytes(tmp_path):
    cg = make_games(tmp_path)
    with pytest.raises(ValueError):
        cg.save_snapshot(base64.b64encode(b'nope').decode('ascii'))


def test_save_recording_runs_ffmpeg_and_reports_failure(tmp_path, monkeypatch):
    import sys
    import types
    cg = make_games(tmp_path)
    # save_recording imports voice_notes.ffmpeg_path lazily (it needs google-genai,
    # kept out of this module's own import so the rest of camera_games stays
    # testable without it); fake the module in sys.modules so the real
    # voice_notes.py — and its genai import — is never executed here.
    fake_voice_notes = types.ModuleType('personal_agent.voice_notes')
    fake_voice_notes.ffmpeg_path = lambda: 'ffmpeg-fixture'
    monkeypatch.setitem(sys.modules, 'personal_agent.voice_notes', fake_voice_notes)

    def fake_run(*args, **kwargs):
        return Mock(returncode=1, stderr=b'boom')
    monkeypatch.setattr(games.subprocess, 'run', fake_run)
    with pytest.raises(ValueError, match='MP4'):
        cg.save_recording(base64.b64encode(b'fake-webm').decode('ascii'))


def test_media_permission_flag_is_added_once(monkeypatch):
    from personal_agent import desktop_webview_permissions as perms
    monkeypatch.setattr(perms.sys, 'platform', 'win32')
    env = {perms.ENV: '--disable-gpu'}
    perms.grant_media_permissions(env)
    perms.grant_media_permissions(env)
    parts = env[perms.ENV].split()
    assert parts[0] == '--disable-gpu' and parts.count(perms.MEDIA_FLAG) == 1
    assert '--disable-features=ElasticOverscroll' in parts
    monkeypatch.setattr(perms.sys, 'platform', 'linux')
    other = {}
    perms.grant_media_permissions(other)
    assert other == {}
