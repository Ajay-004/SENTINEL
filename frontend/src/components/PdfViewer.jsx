import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileWarning,
  Loader2,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
  ScanSearch,
} from "lucide-react";
import { apiBlobUrl, downloadDocument, openDocument } from "../lib/api";
import { cn } from "./ui";

export function PdfPageViewer({
  documentId,
  page = 1,
  totalPages = 1,
  onPageChange,
  compact = false,
  verification = false,
  className,
}) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [scale, setScale] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [fitWidth, setFitWidth] = useState(compact ? 320 : 860);
  const [xAxis, setXAxis] = useState({ max: 0, value: 0 });

  const scrollRef = useRef(null);
  const rootRef = useRef(null);
  const hoveredRef = useRef(false);
  const scaleRef = useRef(scale);

  useEffect(() => {
    scaleRef.current = scale;
  }, [scale]);

  useEffect(() => {
    // A new cited page should start fully visible, never mid-zoom.
    if (verification) setScale(1);
  }, [verification, documentId, page]);

  const syncXAxis = useCallback(() => {
    const node = scrollRef.current;
    if (!node) return;
    const max = Math.max(0, node.scrollWidth - node.clientWidth);
    const value = Math.min(Math.max(0, node.scrollLeft), max);
    setXAxis((current) =>
      current.max === max && Math.abs(current.value - value) < 0.5 ? current : { max, value },
    );
  }, []);

  const changeZoom = useCallback((delta) => {
    setScale((value) => Math.min(3, Math.max(0.5, Number((value + Number(delta)).toFixed(2)))));
  }, []);

  const resetZoom = useCallback(() => setScale(1), []);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return undefined;
    const measure = () => {
      const available = node.clientWidth - 24;
      const base = compact ? Math.min(420, Math.max(220, available || 320)) : Math.max(220, Math.min(980, available || 860));
      setFitWidth(base);
    };
    measure();
    const raf = requestAnimationFrame(measure);
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => {
        cancelAnimationFrame(raf);
        window.removeEventListener("resize", measure);
      };
    }
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [compact]);

  useEffect(() => {
    if (verification) return undefined;
    syncXAxis();
    const node = scrollRef.current;
    if (!node) return undefined;
    const raf = requestAnimationFrame(syncXAxis);
    const handleScroll = () => syncXAxis();
    node.addEventListener("scroll", handleScroll, { passive: true });
    let observer;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(syncXAxis);
      observer.observe(node);
    }
    window.addEventListener("resize", syncXAxis);
    return () => {
      cancelAnimationFrame(raf);
      node.removeEventListener("scroll", handleScroll);
      observer?.disconnect();
      window.removeEventListener("resize", syncXAxis);
    };
  }, [url, scale, fitWidth, syncXAxis, verification]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const root = rootRef.current;
      if (!root) return;
      const active = document.activeElement;
      const inside = active ? root.contains(active) : false;
      if (!inside && !hoveredRef.current) return;
      if (!inside) {
        const tag = active?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || active?.isContentEditable) return;
      }
      const key = event.key;
      const code = event.code || "";
      let handled = true;
      if (code === "NumpadAdd" || key === "+" || key === "=" || key === "Add") {
        changeZoom(0.15);
      } else if (code === "NumpadSubtract" || key === "-" || key === "_" || key === "Subtract") {
        changeZoom(-0.15);
      } else if (code === "Numpad0" || key === "0") {
        resetZoom();
      } else {
        handled = false;
      }
      if (handled) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [changeZoom, resetZoom]);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return undefined;

    const pointers = new Map();
    let pan = null;
    let pinch = null;

    const distance = (first, second) =>
      Math.hypot(second.x - first.x, second.y - first.y);

    const startPan = () => {
      const entry = [...pointers.entries()][0];
      if (!entry) {
        pan = null;
        return;
      }
      pan = {
        pointerId: entry[0],
        startX: entry[1].x,
        startY: entry[1].y,
        scrollLeft: node.scrollLeft,
        scrollTop: node.scrollTop,
      };
    };

    const startPinch = () => {
      const [first, second] = [...pointers.values()];
      if (!first || !second) {
        pinch = null;
        return;
      }
      const rect = node.getBoundingClientRect();
      const midX = (first.x + second.x) / 2;
      const midY = (first.y + second.y) / 2;
      pinch = {
        startDistance: Math.max(1, distance(first, second)),
        startScale: scaleRef.current,
        focalX: midX - rect.left + node.scrollLeft,
        focalY: midY - rect.top + node.scrollTop,
        localX: midX - rect.left,
        localY: midY - rect.top,
      };
      pan = null;
    };

    const onPointerDown = (event) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      if (event.target.closest?.("button, input, select, textarea, a")) return;
      if (pointers.size >= 2) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      try {
        node.setPointerCapture(event.pointerId);
      } catch {
        /* ignore */
      }
      node.focus({ preventScroll: true });
      if (pointers.size === 2) startPinch();
      else if (!verification) startPan();
      event.preventDefault();
    };

    const onPointerMove = (event) => {
      if (!pointers.has(event.pointerId)) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

      if (pointers.size >= 2) {
        if (!pinch) startPinch();
        if (!pinch) return;
        const [first, second] = [...pointers.values()];
        const ratio = distance(first, second) / pinch.startDistance;
        const nextScale = Math.min(3, Math.max(0.5, Number((pinch.startScale * ratio).toFixed(3))));
        setScale(nextScale);
        if (!verification) {
          requestAnimationFrame(() => {
            const activeNode = scrollRef.current;
            if (!activeNode) return;
            const scaleRatio = nextScale / pinch.startScale;
            activeNode.scrollLeft = pinch.focalX * scaleRatio - pinch.localX;
            activeNode.scrollTop = pinch.focalY * scaleRatio - pinch.localY;
          });
        }
        event.preventDefault();
        return;
      }

      if (verification) return;
      if (!pan || pan.pointerId !== event.pointerId) return;
      node.scrollLeft = pan.scrollLeft - (event.clientX - pan.startX);
      node.scrollTop = pan.scrollTop - (event.clientY - pan.startY);
      event.preventDefault();
    };

    const finishPointer = (event) => {
      if (!pointers.has(event.pointerId)) return;
      pointers.delete(event.pointerId);
      try {
        node.releasePointerCapture(event.pointerId);
      } catch {
        /* ignore */
      }
      if (pointers.size >= 2) startPinch();
      else if (pointers.size === 1 && !verification) startPan();
      else {
        pan = null;
        pinch = null;
      }
    };

    // Safari can still route some pinch gestures to the page instead of the image.
    const blockPageGesture = (event) => event.preventDefault();

    node.addEventListener("pointerdown", onPointerDown);
    node.addEventListener("pointermove", onPointerMove);
    node.addEventListener("pointerup", finishPointer);
    node.addEventListener("pointercancel", finishPointer);
    node.addEventListener("lostpointercapture", finishPointer);
    node.addEventListener("gesturestart", blockPageGesture, { passive: false });
    node.addEventListener("gesturechange", blockPageGesture, { passive: false });
    node.addEventListener("gestureend", blockPageGesture, { passive: false });
    return () => {
      node.removeEventListener("pointerdown", onPointerDown);
      node.removeEventListener("pointermove", onPointerMove);
      node.removeEventListener("pointerup", finishPointer);
      node.removeEventListener("pointercancel", finishPointer);
      node.removeEventListener("lostpointercapture", finishPointer);
      node.removeEventListener("gesturestart", blockPageGesture);
      node.removeEventListener("gesturechange", blockPageGesture);
      node.removeEventListener("gestureend", blockPageGesture);
    };
  }, [verification]);

  useEffect(() => {
    let revoked = "";
    let cancelled = false;
    setLoading(true);
    setError("");
    setUrl("");
    apiBlobUrl(`/api/documents/${documentId}/pages/${page}`)
      .then((objectUrl) => {
        if (cancelled) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        revoked = objectUrl;
        setUrl(objectUrl);
      })
      .catch((caught) => {
        if (!cancelled) setError(caught.message || "This page could not be rendered.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [documentId, page, reloadKey]);

  const canPrev = Number(page) > 1;
  const canNext = Number(page) < Number(totalPages || 1);
  const zoom = Math.round(scale * 100);
  const xMax = Math.max(0, Math.round(xAxis.max));
  const xValue = Math.min(Math.max(0, Math.round(xAxis.value)), xMax);
  const xPercent = xMax > 0 ? Math.round((xValue / xMax) * 100) : 0;

  return (
    <div
      ref={rootRef}
      className={cn("overflow-hidden rounded-xl border-[3px] border-[var(--border)] bg-[var(--surface-2)]", className)}
      onPointerEnter={() => {
        hoveredRef.current = true;
      }}
      onPointerLeave={() => {
        hoveredRef.current = false;
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--border)] bg-[var(--surface)] px-2 py-1.5">
        <div className="flex min-w-0 items-center gap-1">
          {verification ? (
            <>
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md border-2 border-[var(--border)] bg-[var(--cyan)] text-[#111]">
                <ScanSearch size={13} />
              </span>
              <span className="truncate px-1 text-[0.65rem] font-black uppercase tracking-wide">
                Verified page {page}
              </span>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={!canPrev || loading}
                onClick={() => onPageChange?.(Math.max(1, Number(page) - 1))}
                className="grid h-7 w-7 place-items-center rounded-md border-2 border-[var(--border)] bg-[var(--surface)] disabled:opacity-40"
                aria-label="Previous page"
              >
                <ChevronLeft size={14} />
              </button>
              <span className="px-1 text-[0.65rem] font-black uppercase tracking-wide">
                Page {page} / {totalPages || 1}
              </span>
              <button
                type="button"
                disabled={!canNext || loading}
                onClick={() => onPageChange?.(Math.min(Number(totalPages || 1), Number(page) + 1))}
                className="grid h-7 w-7 place-items-center rounded-md border-2 border-[var(--border)] bg-[var(--surface)] disabled:opacity-40"
                aria-label="Next page"
              >
                <ChevronRight size={14} />
              </button>
            </>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => changeZoom(-0.15)}
            className="grid h-7 w-7 place-items-center rounded-md border-2 border-[var(--border)] bg-[var(--surface)]"
            aria-label="Zoom out"
            aria-keyshortcuts="-"
            title="Zoom out (- or keypad -)"
          >
            <Minus size={13} />
          </button>
          <button
            type="button"
            onClick={resetZoom}
            className="min-w-11 rounded-md border-2 border-[var(--border)] bg-[var(--surface)] px-1.5 py-1 text-center text-[0.6rem] font-black"
            aria-label="Reset zoom"
            aria-keyshortcuts="0"
            title="Reset zoom (0 or keypad 0)"
          >
            {zoom}%
          </button>
          <button
            type="button"
            onClick={() => changeZoom(0.15)}
            className="grid h-7 w-7 place-items-center rounded-md border-2 border-[var(--border)] bg-[var(--surface)]"
            aria-label="Zoom in"
            aria-keyshortcuts="+"
            title="Zoom in (+ or keypad +)"
          >
            <Plus size={13} />
          </button>
        </div>
      </div>
      <div
        ref={scrollRef}
        tabIndex={0}
        className={cn(
          "select-none bg-[var(--surface-3)] p-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--violet)]",
          verification
            ? "flex items-center justify-center overflow-hidden"
            : "nb-scroll cursor-grab overflow-auto overscroll-contain active:cursor-grabbing",
          compact ? "h-64" : verification ? "h-[clamp(260px,54vh,660px)]" : "max-h-[70vh]",
        )}
        style={{ touchAction: "none" }}
        aria-label={
          verification
            ? `Exact cited page ${page}. The full page is visible at 100 percent. Pinch or use the zoom buttons to inspect it.`
            : `PDF page viewer for page ${page}. Drag to pan the page. Pinch with two fingers to zoom the page only. Press plus or minus, including the numeric keypad, to zoom.`
        }
      >
        {loading ? (
          <div className={cn("grid place-items-center gap-2", verification ? "h-full" : compact ? "h-40" : "h-72")}>
            <Loader2 size={26} className="animate-spin" />
            <p className="text-[0.65rem] font-bold uppercase tracking-wide nb-muted">Rendering page…</p>
          </div>
        ) : error ? (
          <div className={cn("flex flex-col items-center justify-center gap-2 text-center", verification ? "h-full" : compact ? "h-40" : "h-72")}>
            <FileWarning size={26} className="text-[var(--danger)]" />
            <p className="max-w-xs px-3 text-xs font-bold nb-muted">{error}</p>
            <button
              type="button"
              onClick={() => setReloadKey((value) => value + 1)}
              className="inline-flex items-center gap-1 rounded-md border-2 border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[0.62rem] font-black uppercase"
            >
              <RotateCcw size={12} /> Retry
            </button>
          </div>
        ) : url ? (
          verification ? (
            <img
              src={url}
              alt={`Exact cited page ${page} of the source document`}
              draggable={false}
              onError={() => {
                setError("The page image could not be loaded. Please retry.");
                setUrl("");
              }}
              className="block max-h-full max-w-full rounded-md border-2 border-[var(--border)] bg-white object-contain shadow-[var(--shadow-sm)]"
              style={{
                transform: `scale(${scale})`,
                transformOrigin: "center center",
                willChange: "transform",
              }}
            />
          ) : (
            <div className="min-h-full min-w-full">
              <img
                src={url}
                alt={`Page ${page} of the source document`}
                draggable={false}
                onLoad={() => requestAnimationFrame(syncXAxis)}
                onError={() => {
                  setError("The page image could not be loaded. Please retry.");
                  setUrl("");
                }}
                className="mx-auto block max-w-none rounded-md border-2 border-[var(--border)] bg-white shadow-[var(--shadow-sm)]"
                style={{
                  width: `${Math.round(fitWidth * scale)}px`,
                  maxWidth: "none",
                  height: "auto",
                }}
              />
            </div>
          )
        ) : null}
      </div>
      {verification ? (
        <div className="border-t-2 border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-center">
          <p className="text-[0.52rem] font-bold uppercase tracking-wide nb-muted">
            Exact cited page only · full page visible at 100% · pinch or use zoom to inspect
          </p>
        </div>
      ) : (
        <div className="border-t-2 border-[var(--border)] bg-[var(--surface)] px-2 py-1.5">
          <div className="flex items-center gap-2">
            <span className="shrink-0 text-[0.52rem] font-black uppercase tracking-[0.14em] nb-muted">
              X-axis
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(1, xMax)}
              step={1}
              value={xValue}
              disabled={xMax <= 0}
              onChange={(event) => {
                const node = scrollRef.current;
                if (!node) return;
                const value = Number(event.target.value);
                node.scrollLeft = value;
                setXAxis((current) => ({ ...current, value }));
              }}
              className="h-2 min-w-0 flex-1 cursor-pointer accent-[var(--violet)] disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Horizontal scroll (X-axis)"
              title={xMax > 0 ? "Drag to pan the page horizontally (X-axis)" : "The page fits the viewer width — zoom in to pan"}
            />
            <span className="w-10 shrink-0 text-right text-[0.52rem] font-black tabular-nums nb-muted">
              {xPercent}%
            </span>
          </div>
          <p className="mt-0.5 text-[0.5rem] font-bold uppercase tracking-wide nb-muted">
            Drag the page to pan. Pinch or press + / − / 0 to zoom (numeric keypad supported).
          </p>
        </div>
      )}
    </div>
  );
}

export function DocumentViewerModalBody({ document, onAsk }) {
  const [page, setPage] = useState(1);
  const totalPages = document?.pages || document?.pageCount || 1;

  useEffect(() => {
    setPage(1);
  }, [document?.id]);

  if (!document) return null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-[var(--border-soft)] bg-[var(--surface-2)] p-2.5">
        <div className="min-w-0">
          <p className="truncate text-sm font-extrabold">{document.name}</p>
          <p className="text-[0.65rem] font-bold uppercase tracking-wide nb-muted">
            {document.category || "Uncategorized"} · v{document.version || 1} · {totalPages} pages
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => downloadDocument(document.id, document.name)}
            className="nb-btn !px-2.5 !py-1.5 !text-[0.62rem]"
          >
            <Download size={13} /> Download
          </button>
          <button
            type="button"
            onClick={() => openDocument(document.id)}
            className="nb-btn !px-2.5 !py-1.5 !text-[0.62rem]"
          >
            <ExternalLink size={13} /> Open PDF
          </button>
          {onAsk ? (
            <button
              type="button"
              onClick={() => onAsk(document)}
              className="nb-btn nb-btn-primary !px-2.5 !py-1.5 !text-[0.62rem]"
            >
              <Maximize2 size={13} /> Ask about this
            </button>
          ) : null}
        </div>
      </div>
      <PdfPageViewer
        documentId={document.id}
        page={page}
        totalPages={totalPages}
        onPageChange={setPage}
      />
    </div>
  );
}
