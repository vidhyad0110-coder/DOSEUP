import base64, time, urllib.request, json, numpy as np, cv2

# Pill-like test image
img = np.full((320, 320, 3), 128, dtype=np.uint8)
cv2.circle(img, (160, 160), 60, (240, 240, 240), -1)
_, buf = cv2.imencode('.jpg', img)
b64 = base64.b64encode(buf).decode()
body = json.dumps({'image': b64}).encode()

print("Timing 3 direct requests to http://localhost:8765/detect ...")
for i in range(3):
    t0 = time.perf_counter()
    req = urllib.request.Request(
        'http://localhost:8765/detect',
        data=body,
        headers={'Content-Type': 'application/json'},
        method='POST'
    )
    with urllib.request.urlopen(req, timeout=10) as r:
        resp = json.loads(r.read())
    elapsed = time.perf_counter() - t0
    print(f"  Run {i+1}: {elapsed:.2f}s  detected={resp['detected']}")

print("Done.")
