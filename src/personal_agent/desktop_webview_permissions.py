"""Grant camera/microphone access inside uz0's own WebView2 window on Windows.

Root cause (confirmed 2026-12-08): pywebview's EdgeChromium backend never
subscribes to CoreWebView2's PermissionRequested event, and uz0's window has
no browser chrome for WebView2's own permission bar to render into. With
nobody deciding, getUserMedia() just hangs forever — it never resolves or
rejects — and the OS-level per-app camera toggle (Windows Settings) is never
even reached, because WebView2's own internal grant never happens. uz0 only
ever loads its own local HTML, so auto-granting camera/microphone to this one
window is safe; the real gate stays the Windows privacy toggle the owner
already controls.
"""
import logging
import sys
from urllib.parse import urlparse

LOG = logging.getLogger(__name__)


def own_page(uri):
    """Only uz0's own local pages get the camera, never embedded third-party sites (TV, maps, cameras)."""
    parsed = urlparse(str(uri or ''))
    return parsed.scheme == 'file' or (parsed.scheme in ('http', 'https')
                                        and parsed.hostname in ('127.0.0.1', 'localhost', '::1'))


def grant_media_permissions(window):
    if sys.platform != 'win32':
        return
    hooked = False

    def hook():
        nonlocal hooked
        if hooked:
            return
        try:
            import clr
            from webview.platforms.winforms import BrowserView
            clr.AddReference('Microsoft.Web.WebView2.Core')
            from Microsoft.Web.WebView2.Core import CoreWebView2PermissionKind, CoreWebView2PermissionState
            browser = BrowserView.instances.get(window.uid)
            core = browser.webview.CoreWebView2 if browser is not None else None
            if core is None:
                return

            def on_permission_requested(_sender, args):
                if (args.PermissionKind in (CoreWebView2PermissionKind.Camera,
                                            CoreWebView2PermissionKind.Microphone)
                        and own_page(args.Uri)):
                    args.State = CoreWebView2PermissionState.Allow

            core.PermissionRequested += on_permission_requested
            hooked = True
        except Exception:
            LOG.warning('WebView2 media permission hook failed: could not auto-grant camera/microphone.')

    window.events.loaded += hook
