"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Box, Loader2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { GLViewer } from "3dmol";

interface BoxSpec {
  center: { x: number; y: number; z: number };
  size: { x: number; y: number; z: number };
}

export function MolViewer({
  pdbUrl,
  poseUrl,
  ligandCode,
  box,
  height = 460,
  ariaLabel = "Interactive molecular structure",
}: {
  pdbUrl: string;
  poseUrl?: string;
  ligandCode?: string | null;
  box?: BoxSpec | null;
  height?: number;
  ariaLabel?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<GLViewer | null>(null);
  const [visible, setVisible] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [surface, setSurface] = useState(false);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "240px" }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    let viewer: GLViewer | null = null;

    (async () => {
      try {
        const mol = await import("3dmol");
        const element = containerRef.current;
        if (!element || cancelled) return;

        viewer = mol.createViewer(element, {});
        viewerRef.current = viewer;
        const dark = document.documentElement.classList.contains("dark");
        viewer.setBackgroundColor(dark ? 0x14181a : 0xfbfaf7, 1);

        const pdbResponse = await fetch(pdbUrl);
        if (!pdbResponse.ok) throw new Error(`Structure download failed (${pdbResponse.status})`);
        const pdb = await pdbResponse.text();
        if (cancelled) return;
        viewer.addModel(pdb, "pdb");
        viewer.setStyle({ model: 0 }, { cartoon: { color: "spectrum", opacity: 0.92 } });

        if (ligandCode) {
          viewer.setStyle(
            { model: 0, resn: ligandCode },
            { stick: { colorscheme: "orangeCarbon", radius: 0.22 } }
          );
        }

        if (poseUrl) {
          const poseResponse = await fetch(poseUrl);
          if (poseResponse.ok) {
            const pose = await poseResponse.text();
            viewer.addModel(pose, "sdf");
            viewer.setStyle(
              { model: 1 },
              { stick: { colorscheme: "greenCarbon", radius: 0.2 } }
            );
          }
        }

        if (box) {
          viewer.addBox({
            center: { x: box.center.x, y: box.center.y, z: box.center.z },
            dimensions: { w: box.size.x, h: box.size.y, d: box.size.z },
            color: "teal",
            opacity: 0.16,
            wireframe: true,
          });
        }

        if (poseUrl) viewer.zoomTo({ model: 1 });
        else if (ligandCode) viewer.zoomTo({ resn: ligandCode });
        else viewer.zoomTo();
        viewer.render();
        if (!cancelled) setState("ready");
      } catch (caught) {
        if (cancelled) return;
        setError(caught instanceof Error ? caught.message : "Could not load the structure.");
        setState("error");
      }
    })();

    return () => {
      cancelled = true;
      try {
        viewer?.clear();
      } catch {
        // The WebGL context may already be gone during navigation.
      }
      viewerRef.current = null;
    };
  }, [visible, pdbUrl, poseUrl, ligandCode, box]);

  const reset = () => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    if (poseUrl) viewer.zoomTo({ model: 1 });
    else if (ligandCode) viewer.zoomTo({ resn: ligandCode });
    else viewer.zoomTo();
    viewer.render();
  };

  const toggleSurface = () => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    if (surface) {
      viewer.removeAllSurfaces();
      setSurface(false);
    } else {
      viewer.addSurface("VDW", { opacity: 0.55, color: "white" }, { model: 0 });
      setSurface(true);
    }
    viewer.render();
  };

  return (
    <div className="relative overflow-hidden rounded-md border bg-muted/20">
      <div ref={containerRef} style={{ height }} aria-label={ariaLabel} role="img" />
      {state === "loading" && (
        <div className="absolute inset-0 flex items-center justify-center bg-background/60">
          <span className="inline-flex items-center gap-2 text-[11px] text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden /> Loading structure
          </span>
        </div>
      )}
      {state === "error" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-background/85 p-6 text-center">
          <AlertTriangle className="size-5 text-destructive" aria-hidden />
          <p className="text-[12px] font-medium">3D view unavailable</p>
          <p className="max-w-sm text-[11px] text-muted-foreground">{error}</p>
        </div>
      )}
      <div className="absolute right-2 top-2 flex gap-1">
        <Button size="icon" variant="secondary" className="size-7" onClick={reset} aria-label="Reset view">
          <RotateCcw className="size-3.5" aria-hidden />
        </Button>
        <Button
          size="icon"
          variant="secondary"
          className="size-7"
          onClick={toggleSurface}
          aria-label={surface ? "Hide molecular surface" : "Show molecular surface"}
          aria-pressed={surface}
        >
          <Box className="size-3.5" aria-hidden />
        </Button>
      </div>
      <p className="pointer-events-none absolute bottom-1.5 left-2 font-mono text-[8px] uppercase tracking-[0.12em] text-muted-foreground">
        drag to rotate · scroll to zoom
      </p>
    </div>
  );
}
