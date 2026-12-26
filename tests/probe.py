"""Validate an installed Onesave host offline. Usage: py tests/probe.py <install-folder>"""
import base64
import hashlib
import json
from pathlib import Path
import struct
import subprocess
import sys

root = Path(sys.argv[1]).resolve()
manifest = json.loads((root / "extension/manifest.json").read_text("utf8"))
assert manifest["name"] == "Onesave" and manifest["version"] == "6.0.0"
key = base64.b64decode(manifest["key"])
extension_id = hashlib.sha256(key).hexdigest()[:32].translate(
    str.maketrans("0123456789abcdef", "abcdefghijklmnop"))
origin = "chrome-extension://" + extension_id + "/"
host = json.loads((root / "jp.videosave.bridge.json").read_text("utf8"))
assert host["allowed_origins"] == [origin]
assert Path(host["path"]) == root / "Bridge.exe"
data = b'{"action":"probe"}'
response = subprocess.check_output([str(root / "Bridge.exe"), origin],
                                   input=struct.pack("<I", len(data)) + data, timeout=10)
assert struct.unpack("<I", response[:4])[0] == len(response) - 4
probe = json.loads(response[4:])
assert probe["ready"] and not probe["missing"], probe["missing"]
assert probe["version"] == manifest["version"] and probe["api"] == 4
print("PASS", manifest["name"], manifest["version"], extension_id)
