"""Add /detect_fast endpoint and test both endpoints."""
import pathlib, py_compile

f = pathlib.Path("pill-server.py")
src = f.read_text(encoding="utf-8")

FAST_EP = '''
@app.post("/detect_fast", response_model=DetectResponse)
def detect_fast(req: DetectRequest):
    """Shape-only detection, no Roboflow - measures pure local detection latency."""
    b64 = req.image
    if "," in b64:
        b64 = b64.split(",", 1)[1]
    try:
        img_bytes = base64.b64decode(b64)
    except Exception as e:
        return DetectResponse(detected=False, confidence=0.0, label="", predictions=[], error=str(e))
    preds: list[Prediction] = []
    if _PIL_OK:
        bgr = _bytes_to_bgr(img_bytes)
        if bgr is not None:
            hit = _detect_pill_shape(bgr)
            if hit:
                preds = [hit]
    if not preds:
        return DetectResponse(detected=False, confidence=0.0, label="", predictions=[])
    best = max(preds, key=lambda p: p.confidence)
    return DetectResponse(detected=True, confidence=best.confidence,
        label=best.label, predictions=preds)

'''

# Insert before the existing /detect endpoint
insert_point = src.index('\n@app.post("/detect", response_model=DetectResponse)')
patched = src[:insert_point] + FAST_EP + src[insert_point:]
f.write_text(patched, encoding="utf-8")
py_compile.compile("pill-server.py", doraise=True)
print(f"OK  lines={len(patched.splitlines())}")
