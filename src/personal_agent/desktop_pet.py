"""uz0 robotcha: a small animated helper that walks along the bottom of the screen.

It lives in its own frameless, transparent, always-on-top window. Clicking it opens a
small chat bubble; text or voice is sent to the same local uz0 agent as the main chat.
"""
import json
import os
import random
import threading
from pathlib import Path

SMALL = (150, 170)
OPEN = (340, 330)


def work_area():
    """Return (left, top, right, bottom) of the usable desktop (above the taskbar)."""
    if os.name == 'nt':
        try:
            import ctypes
            from ctypes import wintypes
            rect = wintypes.RECT()
            if ctypes.windll.user32.SystemParametersInfoW(0x30, 0, ctypes.byref(rect), 0):
                return rect.left, rect.top, rect.right, rect.bottom
        except Exception:
            pass
    try:
        import webview
        screen = webview.screens[0]
        return 0, 0, screen.width, screen.height - 48
    except Exception:
        return 0, 0, 1920, 1032


def enabled(home):
    try:
        return json.loads((Path(home) / 'pet.json').read_text(encoding='utf-8')).get('enabled', True) is not False
    except (OSError, ValueError, AttributeError):
        return True


def set_enabled(home, value):
    path = Path(home) / 'pet.json'
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({'enabled': bool(value)}), encoding='utf-8')


class PetBrain:
    """Pure walking logic, kept separate from the window so it can be tested."""

    def __init__(self, area, size=SMALL, rng=None):
        self.rng = rng or random.Random()
        self.area = area
        self.size = size
        left, _, right, bottom = area
        self.x = float(right - size[0] - 40)
        self.y = float(bottom - size[1])
        self.mode = 'idle'
        self.facing = -1
        self.timer = 1.5
        self.speed = 70.0

    def floor(self):
        return float(self.area[3] - self.size[1])

    def step(self, dt, paused=False):
        """Advance by dt seconds; returns the current state dict."""
        left, _, right, _ = self.area
        lo, hi = float(left), float(right - self.size[0])
        if paused:
            self.mode = 'chat'
            return self.state()
        self.timer -= dt
        if self.mode == 'chat':
            self.mode, self.timer = 'idle', 1.0
        if self.mode == 'walk':
            self.x += self.facing * self.speed * dt
            if self.x <= lo or self.x >= hi:
                self.x = min(max(self.x, lo), hi)
                self.facing *= -1
        if self.timer <= 0:
            roll = self.rng.random()
            if roll < .55:
                self.mode, self.timer = 'walk', self.rng.uniform(2.5, 7)
                if self.rng.random() < .4:
                    self.facing *= -1
            elif roll < .8:
                self.mode, self.timer = 'look', self.rng.uniform(1.5, 3)
            elif roll < .92:
                self.mode, self.timer = 'wave', 1.8
            else:
                self.mode, self.timer = 'idle', self.rng.uniform(2, 5)
        self.y = self.floor()
        return self.state()

    def state(self):
        return {'mode': self.mode, 'facing': self.facing}


class PetApi:
    """JS bridge for the pet window (exposed as window.pywebview.api)."""

    def __init__(self, pet):
        self._pet = pet

    def state(self):
        return self._pet.brain.state()

    def chat(self, text):
        return self._pet.chat(text)

    def voice_start(self):
        return self._pet.call('chat-voice-start')

    def voice_finish(self):
        return self._pet.call('chat-voice-finish')

    def speak(self, text):
        return self._pet.call('chat-speak', {'text': text})

    def open(self, value):
        self._pet.set_open(bool(value))
        return True

    def drag(self, dx, dy):
        self._pet.drag(dx, dy)
        return True

    def show_main(self):
        self._pet.show_main()
        return True

    def hide(self):
        self._pet.close(remember=True)
        return True


class DesktopPet:
    def __init__(self, api):
        self.api = api
        self.window = None
        self.brain = None
        self.opened = False
        self.stop = threading.Event()
        self._lock = threading.Lock()

    # --- agent calls -------------------------------------------------
    def call(self, action, args=None):
        reply = self.api.invoke(action, {'environment': 'local', **(args or {})})
        if not reply.get('ok'):
            raise RuntimeError(reply.get('error') or 'uz0 javob bermadi.')
        return reply.get('result')

    def chat(self, text):
        text = str(text or '').strip()[:8000]
        if not text:
            return {'text': ''}
        result = self.call('hud-chat', {'text': text}) or {}
        answer = result.get('text') or result.get('error') or 'Javob olinmadi.'
        main = self.api._window
        if main is not None:
            try:
                main.evaluate_js('window.uz0AppendChat && window.uz0AppendChat(%s, %s)'
                                 % (json.dumps(text), json.dumps(answer)))
            except Exception:
                pass
        return {'text': answer}

    def show_main(self):
        main = self.api._window
        if main is not None:
            main.restore()
            main.show()

    # --- window ------------------------------------------------------
    def _ui(self, fn):
        if os.name == 'nt' and self.window is not None and getattr(self.window, 'native', None) is not None:
            from System import Action
            self.window.native.BeginInvoke(Action(fn))
        else:
            fn()

    def set_open(self, value):
        with self._lock:
            self.opened = value
            brain, window = self.brain, self.window
        if not window:
            return
        width, height = OPEN if value else SMALL
        brain.size = (width, height)
        left, _, right, bottom = brain.area
        brain.x = min(max(brain.x, left), right - width)
        x, y = int(brain.x), int(bottom - height)
        self._ui(lambda: (window.resize(width, height), window.move(x, y)))

    def drag(self, dx, dy):
        with self._lock:
            if not self.brain:
                return
            left, _, right, _ = self.brain.area
            self.brain.x = min(max(self.brain.x + float(dx), left), right - self.brain.size[0])

    def open_window(self):
        import webview
        with self._lock:
            if self.window is not None:
                return self.window
            self.brain = PetBrain(work_area())
            self.stop.clear()
            ui = Path(__file__).parent / 'desktop' / 'pet.html'
            self.window = webview.create_window(
                'uz0 robotcha', url=str(ui), js_api=PetApi(self), width=SMALL[0], height=SMALL[1],
                x=int(self.brain.x), y=int(self.brain.y), frameless=True, easy_drag=False,
                on_top=True, transparent=True, resizable=False, focus=False,
                background_color='#000000')
            self.window.events.closed += self._closed
        threading.Thread(target=self._walk, name='uz0-pet', daemon=True).start()
        return self.window

    def _closed(self):
        with self._lock:
            self.window = None
        self.stop.set()

    def close(self, remember=False):
        if remember:
            set_enabled(self.api._home, False)
        with self._lock:
            window, self.window = self.window, None
        self.stop.set()
        if window is not None:
            try:
                window.destroy()
            except Exception:
                pass

    def toggle(self, value=None):
        want = (self.window is None) if value is None else bool(value)
        set_enabled(self.api._home, want)
        if want:
            self.open_window()
        else:
            self.close()
        return {'enabled': want}

    def _walk(self):
        tick, last = 1 / 30, None
        with self._lock:
            window = self.window
        if window is None or not window.events.shown.wait(30):
            return
        while not self.stop.wait(tick):
            with self._lock:
                window, brain, paused = self.window, self.brain, self.opened
            if window is None or brain is None:
                return
            before = (int(brain.x), int(brain.y))
            brain.step(tick, paused=paused)
            now = (int(brain.x), int(brain.y))
            if now != before or last is None:
                last = now
                try:
                    self._ui(lambda pos=now: window.move(*pos))
                except Exception:
                    return
