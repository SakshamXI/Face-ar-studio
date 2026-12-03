import { useEffect, useRef, useState } from 'react';
import { OVERLAYS, Settings, defaultsOf } from './ar/overlays';
import { Mode, StudioController, Stats } from './ar/StudioController';

type Sel = Record<string, Settings>;
const load = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; } };
const Btn = ({ on, children, ...p }: { on?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button {...p} className={`rounded-lg border px-3 py-2 text-sm transition disabled:opacity-40 ${on ? 'border-glow bg-glow/20 text-white' : 'border-line bg-panel text-zinc-200 hover:border-glow/60'}`}>{children}</button>
);
const Slider = ({ label, v, min, max, step, set }: { label: string; v: number; min: number; max: number; step: number; set: (n: number) => void }) => (
  <label className="block text-sm text-zinc-300"><span className="flex justify-between"><span>{label}</span><span className="text-zinc-500">{v.toFixed(2)}</span></span>
    <input className="w-full" type="range" min={min} max={max} step={step} value={v} onChange={e => set(+e.target.value)} /></label>
);

export default function App() {
  const videoRef = useRef<HTMLVideoElement>(null), canvasRef = useRef<HTMLCanvasElement>(null), ctl = useRef<StudioController | null>(null);
  const [sel, setSel] = useState<Sel>(() => load('far.sel', {}));
  const [active, setActive] = useState<string | null>(() => Object.keys(load<Sel>('far.sel', {}))[0] ?? null);
  const [mode, setMode] = useState<Mode>(() => load('far.mode', 'quality'));
  const [occlude, setOcclude] = useState(() => load('far.occ', true));
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [status, setStatus] = useState<'idle' | 'starting' | 'live'>('idle');
  const [error, setError] = useState('');
  const [ratio, setRatio] = useState(16 / 9);
  const [tracking, setTracking] = useState(true), [debug, setDebug] = useState(false);
  const [stats, setStats] = useState<Stats>({ fps: 0, latency: 0, face: false, res: '–' });

  useEffect(() => {
    try { ctl.current = new StudioController(videoRef.current!, canvasRef.current!); }
    catch { setError('WebGL is not available in this browser, so 3D overlays cannot render. Try the latest Chrome, Edge, Firefox or Safari.'); return; }
    const c = ctl.current; c.setMode(mode); c.scene.setOcclusion(occlude); c.scene.sync(sel);
    const id = setInterval(() => setStats(c.stats), 500);
    return () => { clearInterval(id); c.dispose(); ctl.current = null; };
  }, []);
  useEffect(() => { ctl.current?.scene.sync(sel); localStorage.setItem('far.sel', JSON.stringify(sel)); }, [sel]);
  useEffect(() => { ctl.current?.setMode(mode); localStorage.setItem('far.mode', JSON.stringify(mode)); }, [mode]);
  useEffect(() => { ctl.current?.scene.setOcclusion(occlude); localStorage.setItem('far.occ', JSON.stringify(occlude)); }, [occlude]);
  useEffect(() => { ctl.current?.scene.setDebug(debug); }, [debug]);
  useEffect(() => { if (ctl.current) ctl.current.engine.enabled = tracking; }, [tracking]);

  const start = async (f = facing) => {
    if (!ctl.current) return;
    setError(''); setStatus('starting');
    try { const { w, h } = await ctl.current.startCamera(f); setRatio(w / h); setStatus('live'); }
    catch (e) {
      ctl.current.stopCamera(); setStatus('idle');
      const n = (e as Error).name;
      setError(n === 'NotAllowedError' ? 'Camera permission was denied. Allow camera access in the browser’s site settings, then press Start camera.'
        : n === 'NotFoundError' ? 'No camera was found on this device.'
        : `Face tracking could not start: ${(e as Error).message}. Check your connection and reload.`);
    }
  };
  const stop = () => { ctl.current?.stopCamera(); setStatus('idle'); };
  const flip = () => { const f = facing === 'user' ? 'environment' : 'user'; setFacing(f); if (status === 'live') start(f); };
  const toggle = (id: string) => { setSel(s => { const n = { ...s }; if (n[id]) delete n[id]; else n[id] = defaultsOf(id); return n; }); setActive(id); };
  const set = (k: keyof Settings, v: number) => active && setSel(s => ({ ...s, [active]: { ...s[active], [k]: v } }));
  const snap = () => { const u = ctl.current?.capture(facing === 'user'); if (!u) return; const a = document.createElement('a'); a.href = u; a.download = `face-ar-${Date.now()}.png`; a.click(); };
  const cur = active ? sel[active] : undefined;
  const live = status === 'live';

  return (
    <div className="flex min-h-full flex-col text-zinc-100">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-line bg-ink/80 px-4 py-3 backdrop-blur">
        <h1 className="text-lg font-semibold tracking-tight">Face AR Studio</h1>
        <span className="text-sm text-zinc-400">Camera {live ? 'on' : status === 'starting' ? 'starting…' : 'off'}</span>
        <span className="text-sm">{stats.fps} fps</span>
        <span className="text-sm text-zinc-400">Tracking {stats.latency.toFixed(1)} ms</span>
        <span className="text-sm text-zinc-400">{stats.res}</span>
        <span className={`text-sm ${stats.face ? 'text-emerald-300' : 'text-amber-300'}`}>{!live ? 'No camera' : !tracking ? 'Tracking paused' : stats.face ? 'Face found' : 'No face found'}</span>
        <div className="ml-auto flex gap-2"><Btn on={mode === 'quality'} onClick={() => setMode('quality')}>Quality</Btn><Btn on={mode === 'performance'} onClick={() => setMode('performance')}>Performance</Btn></div>
      </header>
      <main className="grid flex-1 gap-4 p-4 md:grid-cols-[220px_1fr_260px]">
        <aside className="space-y-4">
          {(['Glasses', 'Masks'] as const).map(cat => (
            <section key={cat}><h2 className="mb-2 text-sm font-medium text-zinc-400">{cat}</h2>
              <div className="grid grid-cols-2 gap-2">
                {OVERLAYS.filter(o => o.category === cat).map(o => (
                  <button key={o.id} onClick={() => toggle(o.id)} className={`flex items-center gap-2 rounded-lg border p-2 text-left text-sm ${sel[o.id] ? 'border-glow bg-glow/15' : 'border-line bg-panel hover:border-glow/60'}`}>
                    <span className="h-6 w-6 shrink-0 rounded-full border border-white/20" style={{ background: o.swatch }} />{o.name}</button>))}
              </div></section>))}
          <Btn onClick={() => { setSel({}); setActive(null); }} disabled={!Object.keys(sel).length}>Reset overlays</Btn>
        </aside>
        <section className="min-w-0">
          <div className="relative mx-auto overflow-hidden rounded-xl border border-line bg-black" style={{ aspectRatio: String(ratio), width: `min(100%, calc(72vh * ${ratio}))` }}>
            <div className="absolute inset-0" style={{ transform: facing === 'user' ? 'scaleX(-1)' : undefined }}>
              <video ref={videoRef} playsInline muted className="h-full w-full" />
              <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
            </div>
            {['left-3 top-3 border-l border-t','right-3 top-3 border-r border-t','left-3 bottom-3 border-b border-l','right-3 bottom-3 border-b border-r'].map(c => <span key={c} className={`pointer-events-none absolute h-5 w-5 border-white/50 ${c}`} />)}
            {!live && <div className="absolute inset-0 grid place-items-center p-6 text-center text-zinc-400">{status === 'starting' ? 'Loading face tracking…' : 'Press Start camera to try the overlays on your face. Video stays on your device.'}</div>}
          </div>
          {error && <p role="alert" className="mx-auto mt-3 max-w-xl rounded-lg border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-200">{error}</p>}
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <Btn onClick={() => start()} disabled={live || status === 'starting'}>Start camera</Btn>
            <Btn onClick={stop} disabled={!live}>Stop camera</Btn>
            <Btn onClick={flip}>Switch camera</Btn>
            <Btn onClick={snap} disabled={!live}>Capture photo</Btn>
            <Btn on={tracking} onClick={() => setTracking(t => !t)}>{tracking ? 'Tracking on' : 'Tracking off'}</Btn>
            <Btn on={debug} onClick={() => setDebug(d => !d)}>Show face axes</Btn>
          </div>
        </section>
        <aside className="space-y-3">
          <h2 className="text-sm font-medium text-zinc-400">{active ? OVERLAYS.find(o => o.id === active)!.name : 'Adjust'}</h2>
          {cur && active ? (<>
            <Slider label="Up / down" v={cur.y} min={-2} max={7} step={0.05} set={v => set('y', v)} />
            <Slider label="Forward / back" v={cur.z} min={0} max={8} step={0.05} set={v => set('z', v)} />
            <Slider label="Size" v={cur.scale} min={0.6} max={1.6} step={0.01} set={v => set('scale', v)} />
            <Slider label="Opacity" v={cur.opacity} min={0.1} max={1} step={0.01} set={v => set('opacity', v)} />
            <Btn onClick={() => setSel(s => ({ ...s, [active]: defaultsOf(active) }))}>Reset adjustments</Btn>
          </>) : <p className="text-sm text-zinc-500">Pick glasses or a mask, then fine-tune the fit here. Choices are saved in this browser.</p>}
          <label className="flex items-center gap-2 pt-2 text-sm text-zinc-300"><input type="checkbox" checked={occlude} onChange={e => setOcclude(e.target.checked)} />Hide parts behind the head</label>
        </aside>
      </main>
    </div>
  );
}