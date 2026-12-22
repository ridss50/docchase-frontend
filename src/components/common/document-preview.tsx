'use client';
import { Download, Maximize, Minus, Plus, RotateCw, ChevronLeft, ChevronRight, FileQuestion } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { api, type ApiError } from '@/lib/api';
import { saveFile } from '@/lib/files';
import { cn } from '@/lib/utils';

interface Props { path: string; params?: Record<string, string>; mimeType: string; filename: string; className?: string }
const PREVIEWABLE = ['application/pdf', 'image/png', 'image/jpeg'];

function PdfPage({ doc, page, scale, rotation, width }: { doc: PDFDocumentProxy; page: number; scale: number; rotation: number; width: number }) {
  const canvas = useRef<HTMLCanvasElement>(null); const [error, setError] = useState(false);
  useEffect(() => {
    let task: { cancel: () => void } | undefined; let stopped = false;
    void doc.getPage(page).then((p) => {
      const el = canvas.current; if (stopped || !el) return;
      const turn = (p.rotate + rotation) % 360; const base = p.getViewport({ scale: 1, rotation: turn }); const ratio = Math.min(devicePixelRatio || 1, 2);
      const viewport = p.getViewport({ scale: Math.min(4, ((width - 32) / base.width) * scale) * ratio, rotation: turn });
      el.width = viewport.width; el.height = viewport.height; el.style.width = `${viewport.width / ratio}px`; el.style.height = `${viewport.height / ratio}px`;
      const render = p.render({ canvas: el, viewport }); task = render; return render.promise;
    }).catch((e: Error) => { if (e.name !== 'RenderingCancelledException') setError(true); });
    return () => { stopped = true; task?.cancel(); };
  }, [doc, page, scale, rotation, width]);
  return error ? <p className="p-8 text-center text-muted-foreground">This page cannot be displayed. Download the file to open it.</p> : <canvas ref={canvas} className="mx-auto bg-white shadow-sm" aria-label={`Page ${page} of ${doc.numPages}`} />;
}
/** Files are fetched with the session, drawn to a canvas or an image element, and never opened as active content. */
export function DocumentPreview({ path, params, mimeType, filename, className }: Props) {
  const frame = useRef<HTMLDivElement>(null); const stage = useRef<HTMLDivElement>(null); const [width, setWidth] = useState(700);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null); const [image, setImage] = useState<string | null>(null); const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1); const [scale, setScale] = useState(1); const [rotation, setRotation] = useState(0); const can = PREVIEWABLE.includes(mimeType); const key = JSON.stringify(params ?? {});
  useEffect(() => { const el = stage.current; if (!el) return; const o = new ResizeObserver(([e]) => e && setWidth(e.contentRect.width)); o.observe(el); return () => o.disconnect(); }, []);
  useEffect(() => {
    if (!can) return;
    let stopped = false; let url: string | undefined; let loaded: PDFDocumentProxy | undefined;
    setPdf(null); setImage(null); setError(null); setPage(1); setScale(1); setRotation(0);
    (async () => {
      const blob = await api.blob(path, JSON.parse(key) as Record<string, string>); if (stopped) return;
      if (mimeType === 'application/pdf') {
        const lib = await import('pdfjs-dist'); lib.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
        const doc = await lib.getDocument({ data: await blob.arrayBuffer() }).promise; if (stopped) { void doc.loadingTask.destroy(); return; }
        loaded = doc; setPdf(doc);
      } else { url = URL.createObjectURL(blob); setImage(url); }
    })().catch((e: ApiError) => { if (!stopped) setError(e.name === 'PasswordException' ? 'This PDF is password protected.' : e.message); });
    return () => { stopped = true; if (url) URL.revokeObjectURL(url); void loaded?.loadingTask.destroy(); };
  }, [path, key, mimeType, can]);
  const download = (): void => void saveFile(path, { params: { ...params, download: 'true' }, fallbackName: filename });
  const zoom = (d: number): void => setScale((s) => Math.min(4, Math.max(0.5, Math.round((s + d) * 100) / 100)));
  return (
    <div ref={frame} className={cn('flex min-h-0 flex-col overflow-hidden rounded-lg border bg-card', className)}>
      <div className="flex flex-wrap items-center gap-1 border-b px-2 py-1.5" role="toolbar" aria-label="Preview controls">
        <span className="mr-auto min-w-0 truncate px-1 text-xs text-muted-foreground" title={filename}>{filename}</span>
        {pdf && pdf.numPages > 1 && <><Button variant="ghost" size="icon-sm" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft /></Button><span className="text-xs tabular-nums">{page} / {pdf.numPages}</span><Button variant="ghost" size="icon-sm" aria-label="Next page" disabled={page >= pdf.numPages} onClick={() => setPage(page + 1)}><ChevronRight /></Button></>}
        {can && <><Button variant="ghost" size="icon-sm" aria-label="Zoom out" onClick={() => zoom(-0.25)}><Minus /></Button><button type="button" className="w-11 rounded text-xs tabular-nums hover:bg-accent" aria-label="Reset zoom" onClick={() => setScale(1)}>{Math.round(scale * 100)}%</button><Button variant="ghost" size="icon-sm" aria-label="Zoom in" onClick={() => zoom(0.25)}><Plus /></Button><Button variant="ghost" size="icon-sm" aria-label="Rotate" onClick={() => setRotation((rotation + 90) % 360)}><RotateCw /></Button><Button variant="ghost" size="icon-sm" aria-label="Full screen" onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : frame.current?.requestFullscreen())}><Maximize /></Button></>}
        <Button variant="ghost" size="icon-sm" aria-label="Download" onClick={download}><Download /></Button>
      </div>
      <div ref={stage} className="min-h-80 flex-1 overflow-auto bg-muted p-4" tabIndex={0} aria-label="Document">
        {!can || error ? <div className="grid h-full min-h-64 place-items-center text-center"><div><FileQuestion className="mx-auto mb-2 size-6 text-muted-foreground" /><p className="font-medium">{error ?? 'No preview for this file type'}</p><p className="mt-1 text-muted-foreground">Download the file to open it on your computer.</p><Button size="sm" variant="outline" className="mt-3" onClick={download}><Download />Download</Button></div></div>
          : pdf ? <PdfPage doc={pdf} page={page} scale={scale} rotation={rotation} width={width} />
            : image ? <div className="grid min-h-full place-items-center overflow-visible"><img src={image} alt={filename} style={{ width: `${scale * 100}%`, transform: `rotate(${rotation}deg)` }} className="max-w-none object-contain" /></div> : <Skeleton className="mx-auto h-96 max-w-lg" />}
      </div>
    </div>
  );
}
