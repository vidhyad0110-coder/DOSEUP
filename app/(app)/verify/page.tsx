'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { markDoseTaken, addEvent } from '@/lib/firebase/firestore';
import { toast } from 'sonner';
import { Timestamp } from 'firebase/firestore';
import {
  CheckCircle2,
  XCircle,
  RefreshCw,
  ScanLine,
  Cpu,
  ServerCrash,
  CameraOff,
} from 'lucide-react';

const CANVAS_SIZE    = 640;
const SCAN_INTERVAL  = 700;   // ms between frames sent to server

type ScanState  = 'idle' | 'scanning' | 'detected' | 'error';
type ServerState = 'checking' | 'ready' | 'offline';
type LiveStatus  = 'waiting' | 'found' | 'notfound';

interface Prediction  { label: string; confidence: number; x: number; y: number; width: number; height: number; }
interface DetectResponse { detected: boolean; confidence: number; label: string; predictions: Prediction[]; error?: string; }

function drawBoxes(overlay: HTMLCanvasElement, preds: Prediction[], imgW: number, imgH: number) {
  const ctx = overlay.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, overlay.width, overlay.height);
  const sx = overlay.width / imgW, sy = overlay.height / imgH;
  for (const p of preds) {
    const x = (p.x - p.width / 2) * sx, y = (p.y - p.height / 2) * sy;
    const w = p.width * sx,             h = p.height * sy;
    ctx.strokeStyle = '#10b981'; ctx.lineWidth = 3;
    ctx.strokeRect(x, y, w, h);
    const lbl = `${p.label}  ${Math.round(p.confidence * 100)}%`;
    ctx.font = 'bold 14px Inter,sans-serif';
    const tw = ctx.measureText(lbl).width;
    ctx.fillStyle = 'rgba(16,185,129,0.88)'; ctx.fillRect(x, y - 26, tw + 14, 24);
    ctx.fillStyle = '#fff'; ctx.fillText(lbl, x + 7, y - 8);
  }
}

export default function VerifyPage() {
  const searchParams = useSearchParams();
  const router       = useRouter();
  const { user }     = useAuth();
  const doseId       = searchParams.get('doseId');

  const videoRef    = useRef<HTMLVideoElement>(null);
  const canvasRef   = useRef<HTMLCanvasElement>(null);
  const overlayRef  = useRef<HTMLCanvasElement>(null);
  const streamRef   = useRef<MediaStream | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pendingRef  = useRef(false);
  const doneRef     = useRef(false);   // prevent double-fire after detection
  const hitsRef     = useRef(0);       // consecutive positive frames counter

  const [scanState,   setScanState]   = useState<ScanState>('idle');
  const [serverState, setServerState] = useState<ServerState>('checking');
  const [liveStatus,  setLiveStatus]  = useState<LiveStatus>('waiting');
  const [confidence,  setConfidence]  = useState(0);
  const [detLabel,    setDetLabel]    = useState('');
  const [cameraError, setCameraError] = useState('');
  const [frameCount,  setFrameCount]  = useState(0);
  const [hitsCount,   setHitsCount]   = useState(0);   // confirming progress

  // ── Check server health ────────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      try {
        const r = await fetch('/api/vision/detect', { signal: AbortSignal.timeout(4000) });
        const b = await r.json() as { ok?: boolean };
        setServerState(b.ok ? 'ready' : 'offline');
      } catch { setServerState('offline'); }
    })();
  }, []);

  // ── Stop everything ────────────────────────────────────────────────────────
  const stopAll = useCallback(() => {
    if (intervalRef.current) { clearInterval(intervalRef.current); intervalRef.current = null; }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    overlayRef.current?.getContext('2d')?.clearRect(0, 0, overlayRef.current.width, overlayRef.current.height);
  }, []);

  useEffect(() => () => stopAll(), [stopAll]);

  // ── Single frame scan ──────────────────────────────────────────────────────
  const runFrame = useCallback(async () => {
    if (pendingRef.current || doneRef.current) return;
    const video   = videoRef.current;
    const canvas  = canvasRef.current;
    const overlay = overlayRef.current;
    if (!video || !canvas || video.videoWidth === 0) return;

    pendingRef.current = true;
    const vw = video.videoWidth, vh = video.videoHeight;

    // Crop only the centre scan-box (54% of shorter dimension)
    // This eliminates background clutter — hands, desk, clothes — before sending
    const cropFrac = 0.54;
    const boxPx    = Math.round(Math.min(vw, vh) * cropFrac);
    const sx       = Math.round((vw - boxPx) / 2);
    const sy       = Math.round((vh - boxPx) / 2);
    const OUT      = 320;   // send a 320×320 image — fast + enough detail
    canvas.width = OUT; canvas.height = OUT;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(video, sx, sy, boxPx, boxPx, 0, 0, OUT, OUT);
    const base64 = canvas.toDataURL('image/jpeg', 0.88).split(',')[1];

    try {
      const res  = await fetch('/api/vision/detect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: base64 }),
        signal: AbortSignal.timeout(6000),
      });
      const data = await res.json() as DetectResponse;
      setFrameCount((n) => n + 1);

      if (data.detected && !doneRef.current) {
        hitsRef.current += 1;
        setHitsCount(hitsRef.current);
        // Require 3 consecutive positive frames to confirm — eliminates false positives
        if (hitsRef.current < 3) {
          setLiveStatus('found');   // show green badge but keep scanning
          setConfidence(data.confidence);
          pendingRef.current = false;
          return;
        }
        // ── CONFIRMED (3 hits) ────────────────────────────────────────────
        doneRef.current = true;
        if (intervalRef.current) { clearInterval(intervalRef.current); intervalRef.current = null; }
        if (overlay) {
          overlay.width = vw; overlay.height = vh;
          // Map prediction coords from 320×320 crop space back to full video space
          const mappedPreds = data.predictions.map((p) => ({
            ...p,
            x: sx + (p.x / OUT) * boxPx,
            y: sy + (p.y / OUT) * boxPx,
            width:  (p.width  / OUT) * boxPx,
            height: (p.height / OUT) * boxPx,
          }));
          drawBoxes(overlay, mappedPreds, vw, vh);
        }
        setLiveStatus('found');
        setConfidence(data.confidence);
        setDetLabel(data.label || 'pill');
        setScanState('detected');
        if (doseId && user) {
          try {
            await markDoseTaken(doseId, 'camera');
            await addEvent({ uid: user.uid, doseId, medName: data.label, type: 'camera_detect', target: 'user', status: 'sent', timestamp: Timestamp.now(), meta: { confidence: data.confidence } });
            toast.success('Dose marked as taken!');
          } catch { toast.error('Detection logged but failed to update dose'); }
        }
      } else {
        // ── NOT DETECTED this frame ────────────────────────────────────────
        hitsRef.current = 0;   // reset consecutive counter on miss
        setHitsCount(0);
        setLiveStatus('notfound');
        if (overlay) { overlay.width = vw; overlay.height = vh; overlay.getContext('2d')?.clearRect(0, 0, vw, vh); }
      }
    } catch {
      setLiveStatus('notfound');
    } finally {
      pendingRef.current = false;
    }
  }, [doseId, user]);

  // ── Start camera + auto-scan loop ─────────────────────────────────────────
  const startCamera = useCallback(async () => {
    setCameraError('');
    setScanState('idle');
    setLiveStatus('waiting');
    setFrameCount(0);
    setHitsCount(0);
    doneRef.current    = false;
    pendingRef.current = false;
    hitsRef.current    = 0;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const vCams   = devices.filter((d) => d.kind === 'videoinput');
      const laptop  = vCams.find((d) => !/iphone|android|phone|virtual|bluetooth|link|mobile|back|rear/i.test(d.label));
      const chosen  = laptop ?? vCams[0];
      const stream  = chosen?.deviceId
        ? await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: chosen.deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } } })
        : await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await new Promise<void>((res) => { videoRef.current!.onloadedmetadata = () => res(); setTimeout(res, 3000); });
        await videoRef.current.play().catch(() => {});
      }
      setScanState('scanning');
      // Start continuous scan loop
      intervalRef.current = setInterval(() => { runFrame().catch(() => {}); }, SCAN_INTERVAL);
    } catch (err: unknown) {
      setCameraError((err as { message?: string })?.message ?? 'Camera access denied');
      setScanState('error');
    }
  }, [runFrame]);

  // Auto-start on mount
  useEffect(() => { startCamera(); }, [startCamera]);

  const resetScan = useCallback(() => {
    stopAll();
    setLiveStatus('waiting');
    setConfidence(0);
    setDetLabel('');
    setFrameCount(0);
    startCamera();
  }, [stopAll, startCamera]);

  const handleManualConfirm = async () => {
    if (!doseId || !user) { router.push('/dashboard'); return; }
    try {
      await markDoseTaken(doseId, 'manual');
      toast.success('Dose confirmed manually');
      router.push('/dashboard');
    } catch { toast.error('Failed to confirm dose'); }
  };

  return (
    <div className="max-w-xl mx-auto space-y-5">

      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold flex items-center gap-2">
          <ScanLine className="w-6 h-6 text-sky-500" />
          Pill Scanner
        </h2>
        <p className="text-muted-foreground text-sm mt-0.5">
          Hold your white tablet inside the box — detection is automatic
        </p>
      </div>

      {/* Server badge */}
      <div className="flex items-center gap-2 px-4 py-2 rounded-xl border text-sm font-medium"
        style={
          serverState === 'ready'
            ? { background: 'rgba(16,185,129,0.08)', borderColor: 'rgba(16,185,129,0.25)', color: '#059669' }
            : serverState === 'offline'
            ? { background: 'rgba(244,63,94,0.08)', borderColor: 'rgba(244,63,94,0.25)', color: '#e11d48' }
            : { background: 'rgba(14,165,233,0.08)', borderColor: 'rgba(14,165,233,0.25)', color: '#0284c7' }
        }>
        {serverState === 'ready'    && <Cpu         className="w-4 h-4 flex-shrink-0" />}
        {serverState === 'offline'  && <ServerCrash className="w-4 h-4 flex-shrink-0" />}
        {serverState === 'checking' && <Cpu         className="w-4 h-4 flex-shrink-0 animate-pulse" />}
        <span className="flex-1">
          {serverState === 'ready'    ? 'Server ready — live scanning active'
            : serverState === 'offline' ? 'Server offline — run: python pill-server.py'
            : 'Connecting to server…'}
        </span>
        {serverState === 'offline' && (
          <button onClick={async () => {
            setServerState('checking');
            try { const r = await fetch('/api/vision/detect', { signal: AbortSignal.timeout(4000) }); const b = await r.json() as { ok?: boolean }; setServerState(b.ok ? 'ready' : 'offline'); }
            catch { setServerState('offline'); }
          }} className="text-xs underline font-semibold ml-2">Retry</button>
        )}
      </div>

      {/* Camera + live overlay */}
      <div className="rounded-2xl border border-slate-200 shadow overflow-hidden bg-black">
        <div className="relative" style={{ aspectRatio: '16/9' }}>
          <video ref={videoRef} className="w-full h-full object-cover" autoPlay playsInline muted />
          <canvas ref={overlayRef} className="absolute inset-0 w-full h-full pointer-events-none" />
          <canvas ref={canvasRef} className="hidden" />

          {/* Initialising */}
          {scanState === 'idle' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/80">
              <div className="w-10 h-10 rounded-full border-4 border-sky-400 border-t-transparent animate-spin" />
              <p className="text-slate-400 text-sm">Starting camera…</p>
            </div>
          )}

          {/* Scanning — scan-box corners + live status badge */}
          {scanState === 'scanning' && (
            <>
              {/* Scan-box corners */}
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="relative" style={{ width: '52%', aspectRatio: '1' }}>
                  <div className="absolute inset-0 rounded-2xl"
                    style={{ border: `2px solid ${liveStatus === 'found' ? 'rgba(16,185,129,0.9)' : 'rgba(14,165,233,0.6)'}` }} />
                  {/* Corners */}
                  {(['tl','tr','bl','br'] as const).map((c) => (
                    <div key={c} className={`absolute w-5 h-5 ${
                      c === 'tl' ? 'top-0 left-0 border-t-2 border-l-2 rounded-tl-lg' :
                      c === 'tr' ? 'top-0 right-0 border-t-2 border-r-2 rounded-tr-lg' :
                      c === 'bl' ? 'bottom-0 left-0 border-b-2 border-l-2 rounded-bl-lg' :
                                   'bottom-0 right-0 border-b-2 border-r-2 rounded-br-lg'
                    }`}
                      style={{ borderColor: liveStatus === 'found' ? '#10b981' : 'white' }} />
                  ))}
                </div>
              </div>

              {/* Live status badge — bottom of video */}
              <div className="absolute bottom-4 left-0 right-0 flex justify-center">
                {liveStatus === 'found' ? (
                  <div className="flex items-center gap-2 px-5 py-2.5 rounded-full font-black text-base"
                    style={{ background: hitsCount >= 2 ? 'rgba(16,185,129,0.97)' : 'rgba(234,179,8,0.92)', color: '#fff', boxShadow: hitsCount >= 2 ? '0 0 24px rgba(16,185,129,0.7)' : '0 0 16px rgba(234,179,8,0.5)' }}>
                    <CheckCircle2 className="w-5 h-5" />
                    {hitsCount >= 3 ? 'CONFIRMED!' : `Confirming… ${hitsCount}/3`}
                  </div>
                ) : liveStatus === 'notfound' ? (
                  <div className="flex items-center gap-2 px-5 py-2.5 rounded-full font-black text-base"
                    style={{ background: 'rgba(239,68,68,0.88)', color: '#fff' }}>
                    <XCircle className="w-5 h-5" />
                    NOT DETECTED
                  </div>
                ) : (
                  <div className="flex items-center gap-2 px-5 py-2 rounded-full text-sm font-semibold"
                    style={{ background: 'rgba(0,0,0,0.65)', color: '#94a3b8' }}>
                    <div className="w-3 h-3 rounded-full border-2 border-sky-400 border-t-transparent animate-spin" />
                    Scanning… {frameCount} frames
                  </div>
                )}
              </div>
              {/* Top label */}
              <div className="absolute top-3 left-3 flex items-center gap-2 px-3 py-1.5 rounded-lg"
                style={{ background: 'rgba(0,0,0,0.65)' }}>
                <div className="w-2 h-2 rounded-full bg-sky-400 animate-pulse" />
                <span className="text-sky-300 text-xs font-bold">LIVE SCAN</span>
                <span className="text-slate-500 text-xs">{frameCount} frames</span>
              </div>
            </>
          )}

          {/* Final DETECTED overlay */}
          {scanState === 'detected' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-5"
              style={{ background: 'rgba(2,44,20,0.92)', backdropFilter: 'blur(4px)' }}>
              <div className="w-28 h-28 rounded-full flex items-center justify-center"
                style={{ background: 'rgba(16,185,129,0.20)', border: '3px solid rgba(16,185,129,0.6)' }}>
                <CheckCircle2 className="w-16 h-16 text-emerald-400" />
              </div>
              <div className="text-center space-y-1">
                <p className="text-5xl font-black text-emerald-300 tracking-widest">TABLET DETECTED!</p>
                <p className="text-emerald-500 text-base">White tablet confirmed · {Math.round(confidence * 100)}% confidence</p>
              </div>
            </div>
          )}

          {/* Error */}
          {scanState === 'error' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-rose-950/85">
              <CameraOff className="w-12 h-12 text-rose-400" />
              <p className="text-xl font-bold text-rose-300">Camera Error</p>
              <p className="text-sm text-rose-400 text-center px-6">{cameraError}</p>
            </div>
          )}
        </div>
      </div>

      {/* Instruction strip */}
      {scanState === 'scanning' && (
        <div className="rounded-xl px-4 py-3 text-sm text-center font-medium"
          style={{ background: liveStatus === 'found' ? 'rgba(16,185,129,0.10)' : 'rgba(14,165,233,0.07)', color: liveStatus === 'found' ? '#059669' : '#0284c7', border: `1px solid ${liveStatus === 'found' ? 'rgba(16,185,129,0.25)' : 'rgba(14,165,233,0.2)'}` }}>
          {liveStatus === 'found'
            ? 'Tablet detected inside scan box — confirming…'
            : 'Hold the white tablet inside the centre box — keep it steady'}
        </div>
      )}

      {/* Buttons */}
      <div className="space-y-3">
        {scanState === 'detected' && (
          <>
            <button onClick={() => router.push('/dashboard')}
              className="w-full h-12 rounded-xl font-semibold text-white flex items-center justify-center gap-2"
              style={{ background: 'linear-gradient(135deg,#10b981,#059669)', boxShadow: '0 4px 20px rgba(16,185,129,0.3)' }}>
              <CheckCircle2 className="w-5 h-5" />Go to Dashboard
            </button>
            <button onClick={resetScan}
              className="w-full h-11 rounded-xl font-semibold text-white flex items-center justify-center gap-2"
              style={{ background: 'linear-gradient(135deg,#0ea5e9,#6366f1)' }}>
              <RefreshCw className="w-5 h-5" />Scan Again
            </button>
          </>
        )}
        {scanState === 'error' && (
          <button onClick={startCamera}
            className="w-full h-12 rounded-xl font-semibold text-white flex items-center justify-center gap-2"
            style={{ background: 'linear-gradient(135deg,#0ea5e9,#059669)' }}>
            <RefreshCw className="w-5 h-5" />Try Again
          </button>
        )}
        {scanState !== 'detected' && (
          <button onClick={handleManualConfirm}
            className="w-full h-11 rounded-xl border border-slate-200 text-slate-400 hover:text-slate-700 hover:border-slate-300 transition-all text-sm font-medium">
            Skip Camera — Confirm Manually
          </button>
        )}
      </div>
    </div>
  );
}
