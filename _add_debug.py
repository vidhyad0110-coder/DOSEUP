import pathlib, py_compile

f = pathlib.Path("pill-server.py")
src = f.read_text(encoding="utf-8")

old = """            _t0 = _t.perf_counter()
            ex = concurrent.futures.ThreadPoolExecutor(max_workers=1)
            fut = ex.submit(client.infer, _p, model_id=MODEL_ID)
            ex.shutdown(wait=False)    # don't wait for the thread on exit
            try:
                result = fut.result(timeout=1.5)"""

new = """            _t0 = _t.perf_counter()
            print(f"[DEBUG] STEP1 before submit  t={_t.perf_counter()-_t0:.3f}s", flush=True)
            ex = concurrent.futures.ThreadPoolExecutor(max_workers=1)
            fut = ex.submit(client.infer, _p, model_id=MODEL_ID)
            ex.shutdown(wait=False)
            print(f"[DEBUG] STEP2 after shutdown  t={_t.perf_counter()-_t0:.3f}s", flush=True)
            try:
                result = fut.result(timeout=1.5)
                print(f"[DEBUG] STEP3 after fut.result OK  t={_t.perf_counter()-_t0:.3f}s", flush=True)"""

if old not in src:
    print("ERROR: old string not found!")
    print("Looking for:", repr(old[:60]))
else:
    src = src.replace(old, new, 1)
    f.write_text(src, encoding="utf-8")
    py_compile.compile("pill-server.py", doraise=True)
    print("OK")
