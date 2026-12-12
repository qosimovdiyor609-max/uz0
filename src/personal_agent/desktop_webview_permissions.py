"""Camera/microphone access for uz0's own WebView2 window on Windows.

pywebview's EdgeChromium backend never answers WebView2's PermissionRequested
event and the window has no browser chrome for a permission bar, so
getUserMedia() waited forever. Hooking the event from pywebview's loaded thread
touched CoreWebView2 off the UI thread and froze the window, so instead the
WebView2 runtime is started with its own flag that accepts media prompts.

Only uz0's own local page can use it: the third-party iframes in Dunyo are
created without allow="camera", and Chromium's permissions policy keeps
cross-origin frames away from the camera and microphone. The Windows privacy
switches stay the owner's real gate.
"""
import os
import sys

MEDIA_FLAG = '--use-fake-ui-for-media-stream'
ENV = 'WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS'


def pywebview_arguments():
    """The arguments pywebview passes itself; the environment variable takes their place."""
    parts = ['--disable-features=ElasticOverscroll']
    try:
        import webview

        if webview.settings.get('ALLOW_FILE_URLS'):
            parts.append('--allow-file-access-from-files')
        if webview.settings.get('REMOTE_DEBUGGING_PORT') is not None:
            parts.append(f"--remote-debugging-port={webview.settings['REMOTE_DEBUGGING_PORT']}")
    except Exception:
        pass
    return parts


def media_arguments(existing=''):
    parts = (existing or '').split()
    for part in pywebview_arguments() + [MEDIA_FLAG]:
        if part not in parts:
            parts.append(part)
    return ' '.join(parts)


def grant_media_permissions(environ=None):
    """Must run before the first WebView2 window is created."""
    if sys.platform != 'win32':
        return
    environ = os.environ if environ is None else environ
    environ[ENV] = media_arguments(environ.get(ENV, ''))
