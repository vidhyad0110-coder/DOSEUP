"""
Patch pill-server.py to skip Roboflow entirely (set client=None at runtime)
and test whether responses now return in ~15ms.
"""
import pathlib, urllib.request, json, base64, numpy as np, cv2, time

# --- build test image ---
img = np.full((320, 320, 3), 128, dtype=np.uint8)
cv2.circle(img, (160, 160), 60, (240, 240, 240), -1)
_, buf = cv2.imencode('.jpg', img)
b64 = base64.b64encode(buf).decode()
body = json.dumps({'image': b64}).encode()

# Hit the /detect endpoint
print("Test with Roboflow bypass (skip_rf=1 header):")
print("Direct /detect (3 requests):")
for i in range(3):
    t0 = time.perf_counter()
    req = urllib.request.Request(
        'http://localhost:8765/detect',
        data=body,
        headers={'Content-Type': 'application/json', 'X-Skip-RF': '1'},
        method='POST'
    )
    with urllib.request.urlopen(req, timeout=15) as r:
        resp = json.loads(r.read())
    elapsed = time.perf_counter() - t0
    print(f"  Run {i+1}: {elapsed:.3f}s  detected={resp['detected']}")
