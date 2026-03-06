"""Replace detect endpoint with proper asyncio-based Roboflow call."""
import pathlib, py_compile

f = pathlib.Path(r"C:\Users\Lenovo\Downloads\doseup 1\pill-server.py")
t = f.read_text(encoding="utf-8")

start = t.index('\n@app.post("/detect"')
end   = t.index('\nif __name__')

NEW_DETECT = '''
@app.post("/detect", response_model=DetectResponse)
async def detect(req: DetectRequest):
    import asyncio
    b64 = req.image
    if "," in b64:
        b64 = b64.split(",", 1)[1]
    try:
        img_bytes = base64.b64decode(b64)
    except Exception as e:
        return DetectResponse(detected=False, confidence=0.0, label="", predictions=[], error=f"Bad base64: {e}")

    preds: list[Prediction] = []

    # Step 1: Roboflow AI — proper async with 1.5s timeout
    if client is not None:
        tmp_path = None
        try:
            with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as tf:
                tf.write(img_bytes)
                tmp_path = tf.name
            _p = tmp_path
            loop = asyncio.get_event_loop()
            result = await asyncio.wait_for(
                loop.run_in_executor(None, lambda: client.infer(_p, model_id=MODEL_ID)),
                timeout=1.5
            )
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
            print(f"[pill-server] Roboflow: {len(preds)} predictions")
        except asyncio.TimeoutError:
            print("[pill-server] Roboflow timeout - shape fallback")
            preds = []
        except Exception as e:
            print(f"[pill-server] Roboflow error: {e}")
            preds = []
        finally:
            if tmp_path:
                try: pathlib.Path(tmp_path).unlink(missing_ok=True)
                except Exception: pass

    # Step 2: Shape/contour detector (runs if Roboflow found nothing)
    if not preds and _PIL_OK:
        loop2 = asyncio.get_event_loop()
        bgr = _bytes_to_bgr(img_bytes)
        if bgr is not None:
            hit = await loop2.run_in_executor(None, _detect_pill_shape, bgr)
            if hit:
                preds = [hit]

    if not preds:
        return DetectResponse(detected=False, confidence=0.0, label="", predictions=[])

    best = max(preds, key=lambda p: p.confidence)
    print(f"[pill-server] DETECTED: {best.label}  conf={best.confidence:.2f}")
    return DetectResponse(detected=True, confidence=best.confidence,
        label=best.label, predictions=preds)

'''

patched = t[:start] + NEW_DETECT + t[end:]
f.write_text(patched, encoding="utf-8")
py_compile.compile(str(f), doraise=True)
print("OK  lines:", len(patched.splitlines()))
