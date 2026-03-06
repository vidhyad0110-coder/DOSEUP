"""Cleanly overwrite just the detect() function in pill-server.py."""
import pathlib, py_compile, textwrap

f = pathlib.Path("pill-server.py")
src = f.read_text(encoding="utf-8")

NEW_DETECT = textwrap.dedent('''\

@app.post("/detect", response_model=DetectResponse)
def detect(req: DetectRequest):
    """Sync endpoint - FastAPI runs this in its thread pool.
    concurrent.futures.Future.result(timeout=1.5) works correctly in Python 3.12
    for sync (non-async) endpoint functions."""
    import time as _t
    b64 = req.image
    if "," in b64:
        b64 = b64.split(",", 1)[1]
    try:
        img_bytes = base64.b64decode(b64)
    except Exception as e:
        return DetectResponse(detected=False, confidence=0.0, label="",
            predictions=[], error=f"Bad base64: {e}")

    preds: list[Prediction] = []

    # Step 1: Roboflow AI - 1.5s hard timeout via concurrent.futures
    # shutdown(wait=False) lets the bg thread die on its own without blocking us
    if client is not None:
        tmp_path = None
        try:
            with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as tf:
                tf.write(img_bytes)
                tmp_path = tf.name
            _p = tmp_path
            _t0 = _t.perf_counter()
            ex = concurrent.futures.ThreadPoolExecutor(max_workers=1)
            fut = ex.submit(client.infer, _p, model_id=MODEL_ID)
            ex.shutdown(wait=False)    # don't wait for the thread on exit
            try:
                result = fut.result(timeout=1.5)
                raw = result.get("predictions", []) if isinstance(result, dict) else []
                preds = [
                    Prediction(
                        label=p.get("class", "pill"),
                        confidence=float(p.get("confidence", 0)),
                        x=float(p.get("x", 0)), y=float(p.get("y", 0)),
                        width=float(p.get("width", 0)), height=float(p.get("height", 0)),
                    )
                    for p in raw if float(p.get("confidence", 0)) >= CONF_MIN
                ]
                print(f"[pill-server] Roboflow OK in {_t.perf_counter()-_t0:.2f}s: {len(preds)} preds")
            except concurrent.futures.TimeoutError:
                print(f"[pill-server] Roboflow timeout at {_t.perf_counter()-_t0:.2f}s - shape fallback")
                preds = []
        except Exception as e:
            print(f"[pill-server] Roboflow error: {e}")
            preds = []
        finally:
            if tmp_path:
                try: pathlib.Path(tmp_path).unlink(missing_ok=True)
                except Exception: pass

    # Step 2: Local shape/contour detector (~15ms, runs when Roboflow returns nothing)
    if not preds and _PIL_OK:
        bgr = _bytes_to_bgr(img_bytes)
        if bgr is not None:
            hit = _detect_pill_shape(bgr)
            if hit:
                preds = [hit]

    if not preds:
        return DetectResponse(detected=False, confidence=0.0, label="", predictions=[])

    best = max(preds, key=lambda p: p.confidence)
    print(f"[pill-server] DETECTED: {best.label}  conf={best.confidence:.2f}")
    return DetectResponse(detected=True, confidence=best.confidence,
        label=best.label, predictions=preds)


''')

# Replace everything from @app.post("/detect" to just before "if __name__"
cut_start = src.index('\n@app.post("/detect"')
cut_end   = src.rindex('if __name__')
patched = src[:cut_start] + NEW_DETECT + src[cut_end:]
f.write_text(patched, encoding="utf-8")

# Verify
py_compile.compile("pill-server.py", doraise=True)
print(f"OK  total lines: {len(patched.splitlines())}")
