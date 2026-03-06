import urllib.request, json, base64, numpy as np, cv2, time

# Test 1: /health response time (sync, no computation)
print("=== /health response times ===")
for i in range(3):
    t0 = time.perf_counter()
    with urllib.request.urlopen("http://localhost:8765/health", timeout=5) as r:
        json.loads(r.read())
    print(f"  health {i+1}: {time.perf_counter()-t0:.3f}s")

# Test 2: /detect but no Roboflow (if we could skip it)
img = np.full((320, 320, 3), 128, dtype=np.uint8)
cv2.circle(img, (160, 160), 60, (240, 240, 240), -1)
_, buf = cv2.imencode('.jpg', img)
b64 = base64.b64encode(buf).decode()
body = json.dumps({'image': b64}).encode()

print("\n=== /detect response times (3 req) ===")
for i in range(3):
    t0 = time.perf_counter()
    req = urllib.request.Request(
        'http://localhost:8765/detect', data=body,
        headers={'Content-Type': 'application/json'}, method='POST')
    with urllib.request.urlopen(req, timeout=15) as r:
        resp = json.loads(r.read())
    elapsed = time.perf_counter() - t0
    print(f"  detect {i+1}: {elapsed:.3f}s  detected={resp['detected']}")
