"""
DoseUp â€” Pill Detection Server
Uses Roboflow inference-sdk to detect pills in images.
Runs on http://localhost:8765
"""

import asyncio
import concurrent.futures
import os
import base64
import io
import sys
import tempfile
import pathlib
from contextlib import asynccontextmanager
from typing import Optional

try:
    from PIL import Image
    import numpy as np
    import cv2
    _PIL_OK = True
except ImportError:
    _PIL_OK = False

try:
    from fastapi import FastAPI, HTTPException
    from fastapi.middleware.cors import CORSMiddleware
    from pydantic import BaseModel
    import uvicorn
except ImportError:
    print("Run: pip install fastapi uvicorn python-multipart")
    sys.exit(1)

try:
    from inference_sdk import InferenceHTTPClient
except ImportError:
    print("Run: pip install -U inference-sdk")
    sys.exit(1)

# â”€â”€ Config (read from env or fallback to .env.local values) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
API_KEY  = os.environ.get("ROBOFLOW_API_KEY",  "nWPtRRhit48SNstkXuAG")
MODEL_ID = os.environ.get("ROBOFLOW_MODEL",    "doseup/2")
PORT     = int(os.environ.get("PILL_SERVER_PORT", "8765"))
CONF_MIN = float(os.environ.get("PILL_CONF_MIN", "0.08"))   # min confidence to report from Roboflow

# â”€â”€ Roboflow client â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
client: Optional[InferenceHTTPClient] = None

@asynccontextmanager
async def lifespan(app: FastAPI):
    global client
    print(f"[pill-server] Connecting to Roboflow  model={MODEL_ID}")
    try:
        client = InferenceHTTPClient(
            api_url="https://detect.roboflow.com",
            api_key=API_KEY,
        )
        print("[pill-server] OK Roboflow client ready")
    except Exception as e:
        print(f"[pill-server] WARNING Could not initialise client: {e}")
    yield
    print("[pill-server] Shutting down")

app = FastAPI(title="DoseUp Pill Detector", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:3001", "http://localhost:3002"],
    allow_methods=["POST", "GET"],
    allow_headers=["*"],
)

# â”€â”€ Request / Response models â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
class DetectRequest(BaseModel):
    image: str          # base64-encoded JPEG/PNG (no data-URI prefix needed)

class Prediction(BaseModel):
    label:      str
    confidence: float
    x: float; y: float; width: float; height: float

class DetectResponse(BaseModel):
    detected:    bool
    confidence:  float
    label:       str
    predictions: list[Prediction]
    error:       Optional[str] = None

# â”€â”€ Helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
def _bytes_to_bgr(img_bytes: bytes):
    """Decode base64-decoded JPEG/PNG bytes to a BGR numpy array."""
    nparr = np.frombuffer(img_bytes, np.uint8)
    return cv2.imdecode(nparr, cv2.IMREAD_COLOR)


def _DUMMY():
    """placeholder â€” replaces old _has_face"""
    return True

def _has_face(img_bytes: bytes) -> bool:  # kept for compat â€” always True now
    return True


# â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
# CORE DETECTOR â€” contour circularity (shape-based, works for ANY pill colour)
# circularity = 4Ï€Â·Area / PerimeterÂ²  â†’  1.0 = perfect circle
# Round pill â‰¥ 0.55 | oval/capsule â‰¥ 0.32
# â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
def _detect_pill_shape(bgr: np.ndarray) -> Optional[Prediction]:
    H, W = bgr.shape[:2]
    mx,  my  = 0, 0
    mx2, my2 = W, H

    # Bilateral filter preserves pill edges; CLAHE boosts contrast
    smooth = cv2.bilateralFilter(bgr, d=9, sigmaColor=55, sigmaSpace=55)
    gray   = cv2.cvtColor(smooth, cv2.COLOR_BGR2GRAY)
    clahe  = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(8, 8))
    gray   = clahe.apply(gray)
    blur   = cv2.GaussianBlur(gray, (5, 5), 1.2)

    AREA_MIN = W * H * 0.004
    AREA_MAX = W * H * 0.70

    def shape_score(cnt):
        """Fast shape-only scoring (no mask ops). Returns (score, conf, cx, cy, bw, bh) or None."""
        area = cv2.contourArea(cnt)
        if area < AREA_MIN or area > AREA_MAX:
            return None
        peri = cv2.arcLength(cnt, True)
        if peri < 10:
            return None
        circ = (4 * 3.14159 * area) / (peri * peri)
        if circ < 0.50:           # round/circular shape required
            return None
        bx, by, bw, bh = cv2.boundingRect(cnt)
        cx, cy = bx + bw / 2.0, by + bh / 2.0
        asp = min(bw, bh) / max(bw, bh) if max(bw, bh) > 0 else 0
        if asp < 0.65:            # not too elongated (circular, not oval)
            return None
        hull_area = cv2.contourArea(cv2.convexHull(cnt))
        convexity = area / hull_area if hull_area > 0 else 0
        if convexity < 0.65:
            return None
        score = circ * 0.40 + asp * 0.25 + convexity * 0.35
        conf  = min(0.95, 0.40 + circ * 0.25 + asp * 0.10 + convexity * 0.10)
        return score, conf, cx, cy, float(bw), float(bh)

    def interior_ok(cnt):
        """True if inside contour is smooth (low std = pill, not hand/bg).
        Only called on the BEST candidate to avoid O(N) mask ops."""
        bx, by, bw, bh = cv2.boundingRect(cnt)
        # crop the blur ROI to the bounding rect for speed
        x1, y1 = max(0, bx), max(0, by)
        x2, y2 = min(W, bx + bw), min(H, by + bh)
        roi_blur = blur[y1:y2, x1:x2]
        roi_cnt  = cnt - np.array([[[x1, y1]]])
        mask = np.zeros((y2 - y1, x2 - x1), np.uint8)
        cv2.drawContours(mask, [roi_cnt], -1, 255, -1)
        vals = roi_blur[mask == 255]
        if len(vals) < 20:
            return False
        mean = float(np.mean(vals))
        std  = float(np.std(vals))
        if mean < 140:
            return False   # not white/bright enough — reject dark objects
        return std <= 45   # smooth interior (pill) vs textured (hand/bg)

    def best_from_contours(cnts):
        candidates = []
        for cnt in cnts:
            r = shape_score(cnt)
            if r is not None:
                candidates.append((r, cnt))
        # sort by shape score desc, verify top candidates with interior check
        candidates.sort(key=lambda x: x[0][0], reverse=True)
        for (score, conf, cx, cy, bw, bh), cnt in candidates[:8]:
            if interior_ok(cnt):
                return Prediction(label="pill", confidence=conf,
                    x=cx, y=cy, width=bw, height=bh), score
        return None, 0.0

    # Method A: Canny edges
    edges  = cv2.Canny(blur, 12, 55)
    edges  = cv2.dilate(edges, None, iterations=2)
    cnts_a, _ = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    pred, sc = best_from_contours(cnts_a)
    if pred:
        print(f"[pill-server] Canny: conf={pred.confidence:.2f}  score={sc:.2f}")
        return pred

    # Method B: Adaptive threshold
    thr = cv2.adaptiveThreshold(blur, 255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY_INV, 31, 6)
    k   = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    thr = cv2.morphologyEx(thr, cv2.MORPH_CLOSE, k, iterations=2)
    thr = cv2.morphologyEx(thr, cv2.MORPH_OPEN,  k, iterations=1)
    cnts_b, _ = cv2.findContours(thr, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    pred, sc = best_from_contours(cnts_b)
    if pred:
        print(f"[pill-server] AdaptThresh: conf={pred.confidence:.2f}  score={sc:.2f}")
        return pred

    # Method C: Otsu
    _, otsu = cv2.threshold(blur, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)
    k2   = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
    otsu = cv2.morphologyEx(otsu, cv2.MORPH_CLOSE, k2, iterations=2)
    otsu = cv2.morphologyEx(otsu, cv2.MORPH_OPEN,  k2, iterations=1)
    cnts_c, _ = cv2.findContours(otsu, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    pred, sc = best_from_contours(cnts_c)
    if pred:
        print(f"[pill-server] Otsu: conf={pred.confidence:.2f}  score={sc:.2f}")
        return pred

    # Method D: Hough circles
    circles = cv2.HoughCircles(blur, cv2.HOUGH_GRADIENT,
        dp=1.2, minDist=20, param1=30, param2=18,
        minRadius=int(min(W, H) * 0.025),
        maxRadius=int(min(W, H) * 0.45))
    if circles is not None:
        import math
        circles = np.round(circles[0, :]).astype(int)
        for (cx, cy, r) in circles:
            cnt_pts = np.array(
                [[[int(cx + r * math.cos(math.radians(a))), int(cy + r * math.sin(math.radians(a)))]]
                 for a in range(0, 360, 10)], dtype=np.int32)
            r2 = shape_score(cnt_pts)
            if r2 is not None and interior_ok(cnt_pts):
                sc2, conf, *_ = r2
                print(f"[pill-server] Hough: r={r}  conf={conf:.2f}")
                return Prediction(label="pill", confidence=conf,
                    x=float(cx), y=float(cy), width=float(r*2), height=float(r*2))

    print("[pill-server] No pill detected")
    return None
# â”€â”€ Health check â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
@app.get("/health")
def health():
    return {"status": "ok", "model": MODEL_ID, "client_ready": client is not None, "cv2": _PIL_OK}

# â”€â”€ Main detection endpoint â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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
            ex.shutdown(wait=False)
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


if __name__ == "__main__":
    print(f"[pill-server] Starting on http://localhost:{PORT}", flush=True)
    print(f"[pill-server] Model: {MODEL_ID}  |  Min confidence: {CONF_MIN}")
    uvicorn.run(app, host="0.0.0.0", port=PORT, log_level="warning")
