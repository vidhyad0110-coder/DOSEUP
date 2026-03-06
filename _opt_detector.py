"""Optimise detector: move interior_std to post-selection, not per-contour."""
import pathlib, py_compile

f = pathlib.Path(r"C:\Users\Lenovo\Downloads\doseup 1\pill-server.py")
t = f.read_text(encoding="utf-8")

# Find the whole _detect_pill_shape function and replace it
start = t.index("def _detect_pill_shape(bgr: np.ndarray)")
end   = t.index("\n# ", start + 100)  # next top-level comment

NEW_FUNC = """def _detect_pill_shape(bgr: np.ndarray) -> Optional[Prediction]:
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
        \"\"\"Fast shape-only scoring (no mask ops). Returns (score, conf, cx, cy, bw, bh) or None.\"\"\"
        area = cv2.contourArea(cnt)
        if area < AREA_MIN or area > AREA_MAX:
            return None
        peri = cv2.arcLength(cnt, True)
        if peri < 10:
            return None
        circ = (4 * 3.14159 * area) / (peri * peri)
        if circ < 0.20:
            return None
        bx, by, bw, bh = cv2.boundingRect(cnt)
        cx, cy = bx + bw / 2.0, by + bh / 2.0
        asp = min(bw, bh) / max(bw, bh) if max(bw, bh) > 0 else 0
        if asp < 0.20:
            return None
        hull_area = cv2.contourArea(cv2.convexHull(cnt))
        convexity = area / hull_area if hull_area > 0 else 0
        if convexity < 0.65:
            return None
        score = circ * 0.40 + asp * 0.25 + convexity * 0.35
        conf  = min(0.95, 0.40 + circ * 0.25 + asp * 0.10 + convexity * 0.10)
        return score, conf, cx, cy, float(bw), float(bh)

    def interior_ok(cnt):
        \"\"\"True if inside contour is smooth (low std = pill, not hand/bg).
        Only called on the BEST candidate to avoid O(N) mask ops.\"\"\"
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
        std = float(np.std(vals))
        return std <= 42    # pills <= 42, hands/bg typically > 42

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
    return None"""

patched = t[:start] + NEW_FUNC + t[end:]
f.write_text(patched, encoding="utf-8")
py_compile.compile(str(f), doraise=True)
print("OK  lines:", len(patched.splitlines()))
