import cv2, numpy as np, time, sys
sys.path.insert(0, r"C:\Users\Lenovo\Downloads\doseup 1")

# Minimal stubs to isolate _detect_pill_shape
from PIL import Image
from pydantic import BaseModel
from typing import Optional

class Prediction(BaseModel):
    label: str = ""
    confidence: float = 0
    x: float = 0; y: float = 0; width: float = 0; height: float = 0

# Load and exec just the function
txt = open(r"C:\Users\Lenovo\Downloads\doseup 1\pill-server.py", encoding="utf-8").read()
idx = txt.index("def _detect_pill_shape")
end = txt.index("\n# ", idx + 100)
fn_code = txt[idx:end]
ns = {"cv2": cv2, "np": np, "Optional": Optional, "Prediction": Prediction}
exec(fn_code, ns)
fn = ns["_detect_pill_shape"]

H, W = 320, 320
f1 = np.ones((H,W,3), dtype=np.uint8)*80
cv2.circle(f1, (160,160), 55, (235,232,228), -1)

# Warmup
fn(f1)

# Benchmark
for label, frame in [
    ("White pill", f1),
    ("Empty frame", np.ones((H,W,3), dtype=np.uint8)*100),
    ("Blue capsule", (lambda f: (cv2.ellipse(f,(160,160),(65,35),0,0,360,(40,100,220),-1), f)[1])(np.ones((H,W,3), dtype=np.uint8)*60)),
]:
    t0 = time.time()
    r = fn(frame)
    ms = int((time.time()-t0)*1000)
    print(f"{label}: detected={r is not None}  {ms}ms")
