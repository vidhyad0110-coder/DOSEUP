"""Remove debug timing prints from pill-server.py."""
import pathlib, py_compile

f = pathlib.Path("pill-server.py")
src = f.read_text(encoding="utf-8")

src = src.replace(
    '            print(f"[DEBUG] STEP1 before submit  t={_t.perf_counter()-_t0:.3f}s", flush=True)\n',
    ''
)
src = src.replace(
    '            print(f"[DEBUG] STEP2 after shutdown  t={_t.perf_counter()-_t0:.3f}s", flush=True)\n',
    ''
)
src = src.replace(
    '                print(f"[DEBUG] STEP3 after fut.result OK  t={_t.perf_counter()-_t0:.3f}s", flush=True)\n',
    ''
)

f.write_text(src, encoding="utf-8")
py_compile.compile("pill-server.py", doraise=True)
print("OK, debug prints removed. Lines:", len(src.splitlines()))
