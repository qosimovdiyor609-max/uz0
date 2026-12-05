"""Build launchable distributions using the project's locked runtime on first launch."""
import os
import plistlib
import subprocess
import sys
import tempfile
import tomllib
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VERSION = tomllib.loads((ROOT/'pyproject.toml').read_text(encoding='utf-8'))['project']['version']
ASSETS = ROOT / 'src/personal_agent/desktop'


def add_project(bundle, prefix):
    files = [ROOT / name for name in ('uv.lock', 'pyproject.toml', 'README.md', 'LICENSE')]
    files.append(ROOT / 'docs/jonli-desktop.md')
    files.extend(ROOT/'scripts'/name for name in ('ensure-hermes.ps1', 'ensure-hermes.sh',
                                                'coolify-entrypoint.sh'))
    files.append(ROOT/'Dockerfile')
    files.extend(p for p in (ROOT / 'src').rglob('*') if p.is_file() and '__pycache__' not in p.parts)
    from privacy_scan import inspect, private_file
    for path in files:
        if (path.is_symlink() or private_file(path) or path.suffix.lower() == '.crt'
                or inspect(path.read_bytes(), str(path))):
            raise ValueError('Desktop paketida maxfiy fayl topildi: '+path.name)
        bundle.write(path, prefix + path.relative_to(ROOT).as_posix())


def build(output):
    output.mkdir(parents=True, exist_ok=True)
    contents = 'uz0.app/Contents/'
    with zipfile.ZipFile(output / 'uz0-macOS.zip', 'w', zipfile.ZIP_DEFLATED) as bundle:
        add_project(bundle, contents + 'Resources/a01/')
        bundle.writestr(contents + 'Info.plist', plistlib.dumps({
            'CFBundleName': 'uz0', 'CFBundleDisplayName': 'uz0', 'CFBundleIdentifier': 'uz.codify.yordamchi',
            'CFBundlePackageType': 'APPL', 'CFBundleExecutable': 'uz0', 'CFBundleIconFile': 'uz0.icns',
            'CFBundleVersion': VERSION, 'CFBundleShortVersionString': VERSION,
            'NSMicrophoneUsageDescription': 'Jonli suhbat uchun mikrofon kerak.',
            'NSScreenCaptureUsageDescription': 'Ekran bo‘yicha savollarga javob berish uchun.',
            'NSHighResolutionCapable': True}))
        bundle.write(ASSETS / 'app.icns', contents + 'Resources/uz0.icns')
        executable = zipfile.ZipInfo(contents + 'MacOS/uz0')
        executable.create_system = 3
        executable.external_attr = 0o100755 << 16
        bundle.writestr(executable, (ROOT / 'scripts/desktop-launch-mac.sh').read_text(encoding='utf-8').encode())
    if sys.platform == 'win32':
        compiler = Path(os.environ['WINDIR']) / 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
        with tempfile.TemporaryDirectory() as temp:
            launcher = Path(temp) / 'uz0.exe'
            subprocess.run([compiler, '/nologo', '/codepage:65001', '/target:winexe', '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll',
                '/win32icon:' + str(ASSETS / 'a01-app.ico'),
                '/out:' + str(launcher), str(ROOT / 'scripts/DesktopLauncher.cs')], check=True)
            with zipfile.ZipFile(output / 'uz0-Windows.zip', 'w', zipfile.ZIP_DEFLATED) as bundle:
                add_project(bundle, 'uz0/')
                bundle.write(launcher, 'uz0/uz0.exe')
                bundle.write(ROOT / 'scripts/desktop-launch.ps1', 'uz0/scripts/desktop-launch.ps1')
            nsis = os.environ.get('NSIS_COMPILER')
            if nsis:
                with zipfile.ZipFile(output/'uz0-Windows.zip') as bundle:
                    bundle.extractall(temp)
                subprocess.run([nsis, '/INPUTCHARSET', 'UTF8', f'/DVERSION={VERSION}',
                    f'/DOUTPUT={output/"uz0-Setup.exe"}', f'/DPAYLOAD={Path(temp)/"uz0"}',
                    str(ROOT/'scripts/uz0.nsi')], check=True)


if __name__ == '__main__':
    build(ROOT / 'dist')
