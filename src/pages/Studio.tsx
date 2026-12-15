import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Brush, Eraser, PaintBucket, Pipette, Play, Pause, Plus, Copy, Trash2, Eye, EyeOff,
  ChevronUp, ChevronDown, Layers as LayersIcon, Shapes, Download, Ghost, Undo2, ArrowLeft, Save, WandSparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { floodFill, hexToRgba } from "@/lib/floodFill";
import { canAddStudioLayer, MAX_STUDIO_LAYERS } from "@/lib/studioLayers";
import { StoryboardPanel } from "@/components/StoryboardPanel";
import { supabase } from "@/integrations/supabase/client";
import type { Storyboard, StoryboardFrame } from "@/lib/storyboard";

const W = 960, H = 540;
const STORE = "toonbox-studio-v1";
const PALETTE = ["#1f140f", "#ffffff", "#e0522a", "#f6b42c", "#1f7a6d", "#2f6fd6", "#8a3fa0", "#e88aa6", "#7a4a2a", "#c9a27a", "#5cb85c", "#9aa0a6"];
type Tool = "brush" | "eraser" | "bucket" | "picker";
type Layer = { id: string; name: string; visible: boolean };
type Frame = { id: string; cels: Record<string, HTMLCanvasElement>; plan?: StoryboardFrame };

const uid = () => Math.random().toString(36).slice(2, 9);
const newCel = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; return c; };
const ctx2d = (c: HTMLCanvasElement) => c.getContext("2d", { willReadFrequently: true })!;
const DEFAULT_LAYERS: Layer[] = [
  { id: "bg", name: "Background", visible: true },
  { id: "char", name: "Character", visible: true },
  { id: "fg", name: "Foreground", visible: true },
];
const makeFrame = (layers: Layer[], plan?: StoryboardFrame): Frame => ({ id: uid(), cels: Object.fromEntries(layers.map(l => [l.id, newCel()])), plan });
const cloneCel = (c: HTMLCanvasElement) => { const n = newCel(); ctx2d(n).drawImage(c, 0, 0); return n; };

// Asset library: built-in shapes & backgrounds drawn procedurally
const ASSETS: { name: string; kind: "shape" | "bg"; draw: (g: CanvasRenderingContext2D, color: string) => void }[] = [
  { name: "Circle", kind: "shape", draw: (g, c) => { g.fillStyle = c; g.beginPath(); g.arc(W / 2, H / 2, 90, 0, Math.PI * 2); g.fill(); } },
  { name: "Square", kind: "shape", draw: (g, c) => { g.fillStyle = c; g.fillRect(W / 2 - 90, H / 2 - 90, 180, 180); } },
  { name: "Triangle", kind: "shape", draw: (g, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(W / 2, H / 2 - 100); g.lineTo(W / 2 + 110, H / 2 + 90); g.lineTo(W / 2 - 110, H / 2 + 90); g.fill(); } },
  { name: "Star", kind: "shape", draw: (g, c) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 45 : 100, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(W / 2 + r * Math.cos(a), H / 2 + r * Math.sin(a)); } g.fill(); } },
  { name: "Sunset sky", kind: "bg", draw: g => { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, "#f6b42c"); gr.addColorStop(1, "#e0522a"); g.fillStyle = gr; g.fillRect(0, 0, W, H); g.fillStyle = "#fff3c4"; g.beginPath(); g.arc(W * .7, H * .55, 70, 0, Math.PI * 2); g.fill(); } },
  { name: "Savanna", kind: "bg", draw: g => { g.fillStyle = "#bfe3f0"; g.fillRect(0, 0, W, H); g.fillStyle = "#d9a441"; g.fillRect(0, H * .65, W, H); g.fillStyle = "#4a3020"; g.fillRect(W * .2, H * .4, 14, H * .27); g.fillStyle = "#3f7a3a"; g.beginPath(); g.ellipse(W * .2 + 7, H * .4, 110, 28, 0, 0, Math.PI * 2); g.fill(); } },
  { name: "Night", kind: "bg", draw: g => { g.fillStyle = "#14213d"; g.fillRect(0, 0, W, H); g.fillStyle = "#fff"; for (let i = 0; i < 60; i++) g.fillRect((i * 157) % W, (i * 89) % (H * .7), 2, 2); g.fillStyle = "#f4f1de"; g.beginPath(); g.arc(W * .8, H * .2, 40, 0, Math.PI * 2); g.fill(); } },
];

export default function Studio() {
  const view = useRef<HTMLCanvasElement>(null);
  const [layers, setLayers] = useState<Layer[]>(DEFAULT_LAYERS);
  const framesRef = useRef<Frame[]>([makeFrame(DEFAULT_LAYERS)]);
  const [frameCount, setFrameCount] = useState(1);
  const [cur, setCur] = useState(0);
  const [activeLayer, setActiveLayer] = useState("char");
  const [tool, setTool] = useState<Tool>("brush");
  const [color, setColor] = useState("#1f140f");
  const [size, setSize] = useState(6);
  const [fps, setFps] = useState(12);
  const [playing, setPlaying] = useState(false);
  const [onion, setOnion] = useState(true);
  const [onionPrev, setOnionPrev] = useState(1);
  const [onionNext, setOnionNext] = useState(0);
  const [onionOpacity, setOnionOpacity] = useState(30);
  const [panel, setPanel] = useState<null | "layers" | "assets" | "onion" | "export" | "storyboard">(null);
  const [tick, setTick] = useState(0);
  const [userAssets, setUserAssets] = useState<string[]>([]);
  const [exporting, setExporting] = useState(false);
  const [storyIdea, setStoryIdea] = useState("");
  const [storyFrameCount, setStoryFrameCount] = useState(6);
  const [storyboard, setStoryboard] = useState<Storyboard | null>(null);
  const [generatingStoryboard, setGeneratingStoryboard] = useState(false);
  const drawingSessionTracked = useRef(false);
  const undoRef = useRef<{ frame: number; layer: string; data: ImageData }[]>([]);
  const drawing = useRef<{ x: number; y: number } | null>(null);
  const bump = () => setTick(t => t + 1);

  const frames = framesRef.current;
  const composeFrame = useCallback((g: CanvasRenderingContext2D, f: Frame, opts?: { skipHidden?: boolean }) => {
    for (const l of layers) if (!opts?.skipHidden || l.visible) g.drawImage(f.cels[l.id], 0, 0);
  }, [layers]);

  // Render
  useEffect(() => {
    const g = view.current?.getContext("2d"); if (!g) return;
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, W, H);
    if (onion && !playing) {
      const ghost = (idx: number, tint: string, alpha: number) => {
        const f = frames[idx]; if (!f) return;
        const t = newCel(), tg = ctx2d(t); composeFrame(tg, f, { skipHidden: true });
        tg.globalCompositeOperation = "source-atop"; tg.fillStyle = tint; tg.globalAlpha = .5; tg.fillRect(0, 0, W, H);
        g.globalAlpha = alpha; g.drawImage(t, 0, 0); g.globalAlpha = 1;
      };
      for (let i = onionPrev; i >= 1; i--) ghost(cur - i, "#e0522a", (onionOpacity / 100) / i);
      for (let i = onionNext; i >= 1; i--) ghost(cur + i, "#1f7a6d", (onionOpacity / 100) / i);
    }
    composeFrame(g, frames[cur], { skipHidden: true });
  }, [tick, cur, layers, onion, onionPrev, onionNext, onionOpacity, playing, composeFrame, frames]);

  // Playback
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => setCur(c => (c + 1) % framesRef.current.length), 1000 / fps);
    return () => clearInterval(id);
  }, [playing, fps]);

  // Load / autosave (offline, on device)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORE); if (!raw) return;
      const s = JSON.parse(raw);
      setLayers(s.layers); setFps(s.fps ?? 12); setUserAssets(s.userAssets ?? []);
      setStoryIdea(s.storyIdea ?? ""); setStoryboard(s.storyboard ?? null);
      const fs: Frame[] = s.frames.map((fr: Record<string, string>) => {
        const cels: Record<string, HTMLCanvasElement> = {};
        for (const l of s.layers as Layer[]) {
          const c = newCel(); cels[l.id] = c;
          if (fr[l.id]) { const im = new Image(); im.onload = () => { ctx2d(c).drawImage(im, 0, 0); bump(); }; im.src = fr[l.id]; }
        }
        return { id: uid(), cels, plan: fr.__plan ? JSON.parse(fr.__plan) as StoryboardFrame : undefined };
      });
      framesRef.current = fs.length ? fs : [makeFrame(s.layers)]; setFrameCount(framesRef.current.length);
    } catch { /* ignore corrupt save */ }
  }, []);
  const save = useCallback((silent = false) => {
    try {
      const data = {
        layers, fps, userAssets, storyIdea, storyboard,
        frames: framesRef.current.map(f => ({
          ...Object.fromEntries(layers.map(l => [l.id, f.cels[l.id].toDataURL()])),
          __plan: f.plan ? JSON.stringify(f.plan) : "",
        })),
      };
      localStorage.setItem(STORE, JSON.stringify(data));
      window.__lovableEvents?.track?.("project.project_saved", {
        save_type: silent ? "automatic" : "manual",
        frame_count: framesRef.current.length,
        layer_count: layers.length,
      });
      if (!silent) toast.success("Saved on this device");
    } catch { toast.error("Storage full — export your animation to keep it"); }
  }, [layers, fps, userAssets, storyIdea, storyboard]);
  useEffect(() => { const id = setTimeout(() => save(true), 1500); return () => clearTimeout(id); }, [tick, layers, fps, userAssets, storyIdea, storyboard, frameCount, save]);

  const pos = (e: React.PointerEvent) => {
    const r = view.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
  };
  const pushUndo = () => {
    const c = frames[cur].cels[activeLayer];
    undoRef.current.push({ frame: cur, layer: activeLayer, data: ctx2d(c).getImageData(0, 0, W, H) });
    if (undoRef.current.length > 30) undoRef.current.shift();
  };
  const undo = () => {
    const u = undoRef.current.pop(); if (!u) return;
    const f = framesRef.current[u.frame]; if (f?.cels[u.layer]) { ctx2d(f.cels[u.layer]).putImageData(u.data, 0, 0); setCur(u.frame); bump(); }
  };
  const activeHidden = !layers.find(l => l.id === activeLayer)?.visible;

  const onDown = (e: React.PointerEvent) => {
    if (playing) return;
    const p = pos(e);
    if (tool === "picker") {
      const px = view.current!.getContext("2d")!.getImageData(p.x, p.y, 1, 1).data;
      setColor("#" + [px[0], px[1], px[2]].map(v => v.toString(16).padStart(2, "0")).join("")); setTool("brush"); return;
    }
    if (activeHidden) { toast("This layer is hidden — show it to draw"); return; }
    if (!drawingSessionTracked.current) {
      drawingSessionTracked.current = true;
      window.__lovableEvents?.track?.("project.drawing_session_started", {
        first_tool: tool,
        frame_count: framesRef.current.length,
      });
    }
    pushUndo();
    const cel = frames[cur].cels[activeLayer];
    if (tool === "bucket") {
      const comp = newCel(), cg = ctx2d(comp); composeFrame(cg, frames[cur], { skipHidden: true });
      const g = ctx2d(cel), out = g.getImageData(0, 0, W, H);
      floodFill(cg.getImageData(0, 0, W, H), out, p.x, p.y, hexToRgba(color));
      g.putImageData(out, 0, 0); bump(); return;
    }
    (e.target as Element).setPointerCapture(e.pointerId);
    drawing.current = p; stroke(p, p);
  };
  const stroke = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const g = ctx2d(frames[cur].cels[activeLayer]);
    g.globalCompositeOperation = tool === "eraser" ? "destination-out" : "source-over";
    g.strokeStyle = color; g.lineWidth = tool === "eraser" ? size * 3 : size; g.lineCap = "round"; g.lineJoin = "round";
    g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x + .01, b.y); g.stroke();
    g.globalCompositeOperation = "source-over"; bump();
  };
  const onMove = (e: React.PointerEvent) => { if (!drawing.current) return; const p = pos(e); stroke(drawing.current, p); drawing.current = p; };
  const onUp = () => { drawing.current = null; };

  // Frames
  const addFrame = (dup: boolean) => {
    const f = dup ? { id: uid(), cels: Object.fromEntries(layers.map(l => [l.id, cloneCel(frames[cur].cels[l.id])])) } : makeFrame(layers);
    frames.splice(cur + 1, 0, f); setFrameCount(frames.length); setCur(cur + 1);
    window.__lovableEvents?.track?.("project.frame_created", {
      source: dup ? "duplicate" : "blank",
      frame_count: frames.length,
    });
  };
  const delFrame = () => {
    if (frames.length === 1) { layers.forEach(l => ctx2d(frames[0].cels[l.id]).clearRect(0, 0, W, H)); bump(); return; }
    frames.splice(cur, 1); undoRef.current = []; setFrameCount(frames.length); setCur(Math.max(0, cur - 1));
  };

  const generateStoryboard = async () => {
    const idea = storyIdea.trim();
    if (idea.length < 20) { toast("Add a little more detail to your story idea"); return; }
    setGeneratingStoryboard(true);
    try {
      const { data, error } = await supabase.functions.invoke<Storyboard>("generate-storyboard", {
        body: { idea, frameCount: storyFrameCount },
      });
      if (error) throw error;
      if (!data?.title || !Array.isArray(data.frames) || data.frames.length !== storyFrameCount) {
        throw new Error("Incomplete storyboard response");
      }
      setStoryboard(data);
      toast.success(`Your ${data.frames.length}-frame storyboard is ready`);
    } catch (error) {
      console.error("Storyboard generation failed", error instanceof Error ? error.message : "unknown");
      toast.error("Couldn't generate the storyboard. Your idea is saved — please try again.");
    } finally {
      setGeneratingStoryboard(false);
    }
  };

  const addStoryboardFrames = () => {
    if (!storyboard) return;
    const previousCount = frames.length;
    const firstNewFrame = cur + 1;
    const plannedFrames = storyboard.frames.map(plan => makeFrame(layers, plan));
    frames.splice(firstNewFrame, 0, ...plannedFrames);
    storyboard.frames.forEach((_, index) => {
      window.__lovableEvents?.track?.("project.frame_created", {
        source: "storyboard",
        frame_count: previousCount + index + 1,
      });
    });
    setFrameCount(frames.length); setCur(firstNewFrame); setPlaying(false); setPanel(null);
    toast.success(`${plannedFrames.length} storyboard frames added to your timeline`);
  };

  // Layers
  const moveLayer = (id: string, dir: 1 | -1) => setLayers(ls => {
    const i = ls.findIndex(l => l.id === id), j = i + dir; if (j < 0 || j >= ls.length) return ls;
    const n = [...ls]; [n[i], n[j]] = [n[j], n[i]]; return n;
  });
  const addLayer = () => {
    if (!canAddStudioLayer(layers.length)) { toast(`Up to ${MAX_STUDIO_LAYERS} layers per animation`); return; }
    const l = { id: uid(), name: `Layer ${layers.length + 1}`, visible: true };
    frames.forEach(f => (f.cels[l.id] = newCel())); setLayers([...layers, l]); setActiveLayer(l.id);
  };
  const deleteLayer = (id: string) => {
    if (layers.length <= 1) return;
    frames.forEach(f => delete f.cels[id]); const n = layers.filter(l => l.id !== id); setLayers(n);
    if (activeLayer === id) setActiveLayer(n[n.length - 1].id);
  };

  // Assets
  const stampAsset = (a: typeof ASSETS[number]) => {
    const target = a.kind === "bg" ? (layers.find(l => l.id === "bg")?.id ?? layers[0].id) : activeLayer;
    setActiveLayer(target);
    const c = frames[cur].cels[target];
    undoRef.current.push({ frame: cur, layer: target, data: ctx2d(c).getImageData(0, 0, W, H) });
    a.draw(ctx2d(c), color); bump(); setPanel(null);
  };
  const saveToLibrary = () => {
    const c = frames[cur].cels[activeLayer];
    setUserAssets(u => [c.toDataURL(), ...u].slice(0, 12)); toast.success("Saved to My Library");
  };
  const stampUser = (src: string) => {
    pushUndo(); const im = new Image();
    im.onload = () => { ctx2d(frames[cur].cels[activeLayer]).drawImage(im, 0, 0); bump(); }; im.src = src; setPanel(null);
  };

  // Export
  const exportVideo = async (height: 480 | 720) => {
    const width = Math.round(height * 16 / 9);
    const out = document.createElement("canvas"); out.width = width; out.height = height;
    const g = out.getContext("2d")!;
    if (!("MediaRecorder" in window)) { toast.error("Video export isn't supported on this browser"); return; }
    setExporting(true); setPlaying(false);
    const stream = out.captureStream(fps);
    const mime = ["video/mp4", "video/webm;codecs=vp9", "video/webm"].find(m => MediaRecorder.isTypeSupported(m)) ?? "video/webm";
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: height === 720 ? 4e6 : 2e6 });
    const chunks: Blob[] = []; rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    const done = new Promise<void>(r => (rec.onstop = () => r()));
    const drawF = (f: Frame) => {
      g.fillStyle = "#fff"; g.fillRect(0, 0, width, height);
      for (const l of layers) if (l.visible) g.drawImage(f.cels[l.id], 0, 0, width, height);
      g.font = `600 ${Math.round(height / 28)}px Syne, sans-serif`; g.textAlign = "right";
      g.fillStyle = "rgba(255,255,255,.7)"; g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 2;
      g.strokeText("ToonBoxUniverse", width - 16, height - 16); g.fillText("ToonBoxUniverse", width - 16, height - 16);
    };
    drawF(frames[0]); rec.start();
    const loops = Math.max(1, Math.ceil((2 * fps) / frames.length)); // at least ~2s
    for (let n = 0; n < frames.length * loops; n++) { drawF(frames[n % frames.length]); await new Promise(r => setTimeout(r, 1000 / fps)); }
    rec.stop(); await done;
    const blob = new Blob(chunks, { type: mime.split(";")[0] });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
    a.download = `toonbox-${height}p.${mime.includes("mp4") ? "mp4" : "webm"}`; a.click();
    window.__lovableEvents?.track?.("project.video_exported", {
      resolution: `${height}p`,
      format: mime.includes("mp4") ? "mp4" : "webm",
      fps,
      frame_count: frames.length,
    });
    setExporting(false); setPanel(null); toast.success(`Exported ${height}p video`);
  };

  const ToolBtn = ({ t, icon: I, label }: { t: Tool; icon: typeof Brush; label: string }) => (
    <button aria-label={label} onClick={() => setTool(t)}
      className={cn("flex flex-col items-center gap-0.5 rounded-xl px-3 py-2 text-[11px] font-semibold transition",
        tool === t ? "bg-primary text-primary-foreground shadow-pop" : "text-foreground hover:bg-secondary")}>
      <I className="h-5 w-5" />{label}
    </button>
  );

  return (
    <div className="flex min-h-[100dvh] flex-col bg-background">
      {/* Top bar */}
      <header className="flex items-center gap-2 border-b bg-card px-3 py-2">
        <Button asChild variant="ghost" size="icon" aria-label="Home"><Link to="/"><ArrowLeft /></Link></Button>
        <h1 className="font-display text-lg font-bold">Studio</h1>
        <div className="ml-auto flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label="Undo" onClick={undo}><Undo2 /></Button>
          <Button variant="ghost" size="icon" aria-label="Save" onClick={() => save()}><Save /></Button>
          <Button size="sm" onClick={() => setPanel("export")}><Download className="mr-1 h-4 w-4" />Export</Button>
        </div>
      </header>

      {/* Canvas */}
      <main className="flex flex-1 flex-col items-center justify-center gap-3 p-3">
        <div className="relative w-full max-w-4xl overflow-hidden rounded-2xl border-2 border-foreground shadow-pop">
          <canvas ref={view} width={W} height={H} className="block aspect-video w-full touch-none bg-card"
            style={{ cursor: tool === "picker" ? "copy" : "crosshair" }}
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
          <span className="absolute left-2 top-2 rounded-full bg-foreground/80 px-2 py-0.5 text-xs font-semibold text-background">
            {layers.find(l => l.id === activeLayer)?.name} · {cur + 1}/{frameCount}
          </span>
        </div>

        {/* Colors + size */}
        <div className="flex w-full max-w-4xl flex-wrap items-center gap-2">
          {PALETTE.map(c => (
            <button key={c} aria-label={`Color ${c}`} onClick={() => { setColor(c); if (tool === "eraser" || tool === "picker") setTool("brush"); }}
              className={cn("h-7 w-7 rounded-full border-2 transition", color === c ? "scale-110 border-foreground ring-2 ring-primary" : "border-border")}
              style={{ background: c }} />
          ))}
          <label className="relative h-7 w-7 cursor-pointer overflow-hidden rounded-full border-2 border-dashed border-foreground" aria-label="Custom color">
            <input type="color" value={color} onChange={e => setColor(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
            <Plus className="m-auto h-full w-3" />
          </label>
          <div className="ml-auto flex min-w-[140px] flex-1 items-center gap-2 sm:max-w-[220px]">
            <span className="text-xs font-semibold text-muted-foreground">Size</span>
            <Slider value={[size]} min={1} max={40} onValueChange={v => setSize(v[0])} />
          </div>
        </div>

        {/* Timeline */}
        <section className="w-full max-w-4xl rounded-2xl border bg-card p-2">
          <div className="mb-2 flex items-center gap-1">
            <Button size="icon" variant={playing ? "default" : "secondary"} aria-label={playing ? "Pause" : "Play"} onClick={() => setPlaying(p => !p)}>
              {playing ? <Pause /> : <Play />}
            </Button>
            {[12, 24].map(f => (
              <Button key={f} size="sm" variant={fps === f ? "default" : "outline"} onClick={() => setFps(f)}>{f} fps</Button>
            ))}
            <div className="ml-auto flex gap-1">
              <Button size="icon" variant="ghost" aria-label="New frame" onClick={() => addFrame(false)}><Plus /></Button>
              <Button size="icon" variant="ghost" aria-label="Duplicate frame" onClick={() => addFrame(true)}><Copy /></Button>
              <Button size="icon" variant="ghost" aria-label="Delete frame" onClick={delFrame}><Trash2 /></Button>
            </div>
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {Array.from({ length: frameCount }).map((_, i) => (
              <button key={frames[i]?.id ?? i} onClick={() => { setPlaying(false); setCur(i); }}
                aria-label={frames[i]?.plan ? `Frame ${i + 1}: ${frames[i].plan.title}` : `Frame ${i + 1}`}
                className={cn("relative flex h-12 min-w-[52px] items-center justify-center rounded-lg border-2 text-sm font-bold",
                  i === cur ? "border-primary bg-primary/10 text-primary" : "border-border bg-background text-muted-foreground")}>
                {i + 1}
                {frames[i]?.plan && <span className="absolute bottom-1 h-1.5 w-6 rounded-full bg-accent" aria-hidden="true" />}
              </button>
            ))}
          </div>
          {frames[cur]?.plan && (
            <div className="mt-2 rounded-xl bg-secondary p-3 text-sm">
              <p className="font-bold">{frames[cur].plan.title} <span className="font-normal text-muted-foreground">· {frames[cur].plan.shot} · {frames[cur].plan.duration_seconds}s</span></p>
              <p className="mt-1">{frames[cur].plan.action}</p>
              <p className="mt-1 text-xs text-muted-foreground">Draw: {frames[cur].plan.visual_prompt}</p>
            </div>
          )}
        </section>
      </main>

      {/* Bottom toolbar */}
      <nav className="sticky bottom-0 flex items-center justify-around gap-1 overflow-x-auto border-t bg-card px-2 py-1.5">
        <ToolBtn t="brush" icon={Brush} label="Brush" />
        <ToolBtn t="eraser" icon={Eraser} label="Eraser" />
        <ToolBtn t="bucket" icon={PaintBucket} label="Fill" />
        <ToolBtn t="picker" icon={Pipette} label="Pick" />
        <span className="mx-1 h-8 w-px bg-border" />
        {([["layers", LayersIcon, "Layers"], ["onion", Ghost, "Onion"], ["storyboard", WandSparkles, "Storyboard"], ["assets", Shapes, "Library"]] as const).map(([k, I, label]) => (
          <button key={k} onClick={() => setPanel(k)} className={cn("flex flex-col items-center gap-0.5 rounded-xl px-3 py-2 text-[11px] font-semibold hover:bg-secondary",
            k === "onion" && onion && "text-accent")}>
            <I className="h-5 w-5" />{label}
          </button>
        ))}
      </nav>

      <Sheet open={!!panel} onOpenChange={o => !o && !exporting && setPanel(null)}>
        <SheetContent side="bottom" className="max-h-[80dvh] overflow-y-auto rounded-t-3xl">
          {panel === "layers" && (<>
            <SheetHeader><SheetTitle className="font-display">Layers</SheetTitle></SheetHeader>
            <p className="mb-3 text-sm text-muted-foreground">Top of the list is drawn on top. Tap a layer to draw on it.</p>
            <ul className="space-y-2">
              {[...layers].reverse().map(l => (
                <li key={l.id} onClick={() => setActiveLayer(l.id)}
                  className={cn("flex cursor-pointer items-center gap-2 rounded-xl border-2 p-2", activeLayer === l.id ? "border-primary bg-primary/10" : "border-border")}>
                  <Button size="icon" variant="ghost" aria-label="Toggle visibility" onClick={e => { e.stopPropagation(); setLayers(ls => ls.map(x => x.id === l.id ? { ...x, visible: !x.visible } : x)); }}>
                    {l.visible ? <Eye /> : <EyeOff className="text-muted-foreground" />}
                  </Button>
                  <span className="flex-1 font-semibold">{l.name}</span>
                  <Button size="icon" variant="ghost" aria-label="Move up" onClick={e => { e.stopPropagation(); moveLayer(l.id, 1); }}><ChevronUp /></Button>
                  <Button size="icon" variant="ghost" aria-label="Move down" onClick={e => { e.stopPropagation(); moveLayer(l.id, -1); }}><ChevronDown /></Button>
                  <Button size="icon" variant="ghost" aria-label="Delete layer" disabled={layers.length <= 1} onClick={e => { e.stopPropagation(); deleteLayer(l.id); }}><Trash2 /></Button>
                </li>
              ))}
            </ul>
            <Button className="mt-3 w-full" variant="outline" onClick={addLayer} disabled={!canAddStudioLayer(layers.length)}><Plus className="mr-1 h-4 w-4" />Add layer ({layers.length}/{MAX_STUDIO_LAYERS})</Button>
          </>)}

          {panel === "onion" && (<>
            <SheetHeader><SheetTitle className="font-display">Onion skin</SheetTitle></SheetHeader>
            <div className="mt-4 space-y-5">
              <label className="flex items-center justify-between font-semibold">Show nearby frames <Switch checked={onion} onCheckedChange={setOnion} /></label>
              <div><p className="mb-2 text-sm font-semibold">Previous frames <span className="text-primary">(orange)</span>: {onionPrev}</p>
                <Slider value={[onionPrev]} min={0} max={2} step={1} onValueChange={v => setOnionPrev(v[0])} /></div>
              <div><p className="mb-2 text-sm font-semibold">Next frames <span className="text-accent">(teal)</span>: {onionNext}</p>
                <Slider value={[onionNext]} min={0} max={2} step={1} onValueChange={v => setOnionNext(v[0])} /></div>
              <div><p className="mb-2 text-sm font-semibold">Opacity: {onionOpacity}%</p>
                <Slider value={[onionOpacity]} min={10} max={80} step={5} onValueChange={v => setOnionOpacity(v[0])} /></div>
            </div>
          </>)}

          {panel === "assets" && (<>
            <SheetHeader><SheetTitle className="font-display">Library</SheetTitle></SheetHeader>
            <h3 className="mb-2 mt-3 text-sm font-bold">Shapes (uses current color)</h3>
            <div className="grid grid-cols-4 gap-2">{ASSETS.filter(a => a.kind === "shape").map(a => <AssetTile key={a.name} a={a} color={color} onClick={() => stampAsset(a)} />)}</div>
            <h3 className="mb-2 mt-4 text-sm font-bold">Backgrounds</h3>
            <div className="grid grid-cols-3 gap-2">{ASSETS.filter(a => a.kind === "bg").map(a => <AssetTile key={a.name} a={a} color={color} onClick={() => stampAsset(a)} />)}</div>
            <div className="mb-2 mt-4 flex items-center justify-between"><h3 className="text-sm font-bold">My Library</h3>
              <Button size="sm" variant="outline" onClick={saveToLibrary}>Save current layer</Button></div>
            {userAssets.length === 0 ? <p className="text-sm text-muted-foreground">Drawings you save appear here.</p> :
              <div className="grid grid-cols-3 gap-2">{userAssets.map((s, i) => (
                <button key={i} onClick={() => stampUser(s)} className="aspect-video overflow-hidden rounded-lg border-2 bg-card hover:border-primary"><img src={s} alt="Saved drawing" className="h-full w-full object-contain" /></button>
              ))}</div>}
          </>)}

          {panel === "storyboard" && (<>
            <SheetHeader><SheetTitle className="font-display">AI Storyboard</SheetTitle></SheetHeader>
            <p className="mb-4 text-sm text-muted-foreground">Turn a story idea into a shot-by-shot plan, then add it straight to your timeline.</p>
            <StoryboardPanel
              idea={storyIdea}
              onIdeaChange={setStoryIdea}
              frameCount={storyFrameCount}
              onFrameCountChange={setStoryFrameCount}
              generating={generatingStoryboard}
              storyboard={storyboard}
              onGenerate={generateStoryboard}
              onAddFrames={addStoryboardFrames}
            />
          </>)}

          {panel === "export" && (<>
            <SheetHeader><SheetTitle className="font-display">Export video</SheetTitle></SheetHeader>
            <p className="mb-4 text-sm text-muted-foreground">{frameCount} frames at {fps} fps. Free videos include a small ToonBoxUniverse mark.</p>
            <div className="grid grid-cols-2 gap-3">
              <Button variant="outline" className="h-16 flex-col" disabled={exporting} onClick={() => exportVideo(480)}><span className="font-bold">480p</span><span className="text-xs text-muted-foreground">Smaller, saves data</span></Button>
              <Button className="h-16 flex-col" disabled={exporting} onClick={() => exportVideo(720)}><span className="font-bold">720p HD</span><span className="text-xs opacity-80">Sharper</span></Button>
            </div>
            {exporting && <p className="mt-3 text-center text-sm font-semibold text-primary">Recording your animation…</p>}
          </>)}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function AssetTile({ a, color, onClick }: { a: typeof ASSETS[number]; color: string; onClick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const g = ref.current!.getContext("2d")!; g.clearRect(0, 0, W, H); a.draw(g, color); }, [a, color]);
  return (
    <button onClick={onClick} className="flex flex-col items-center gap-1 rounded-xl border-2 border-border bg-background p-1 hover:border-primary">
      <canvas ref={ref} width={W} height={H} className="aspect-video w-full rounded-md" />
      <span className="text-xs font-semibold">{a.name}</span>
    </button>
  );
}
