"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { SimulationLinkDatum, SimulationNodeDatum } from "d3-force";

interface GraphNode {
  id: string;
  name: string;
  isInput: boolean;
}

interface GraphEdge {
  source: string;
  target: string;
  score: number;
}

interface PositionedNode extends GraphNode, SimulationNodeDatum {
  x: number;
  y: number;
}

interface SimulationEdge extends SimulationLinkDatum<PositionedNode> {
  score: number;
}

export function NetworkGraph({
  nodes,
  edges,
  height = 480,
}: {
  nodes: GraphNode[];
  edges: GraphEdge[];
  height?: number;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [width, setWidth] = useState(720);
  const [visible, setVisible] = useState(false);
  const [positions, setPositions] = useState<PositionedNode[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);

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
    const element = containerRef.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      const next = entries[0]?.contentRect.width;
      if (next) setWidth(Math.max(320, Math.round(next)));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || nodes.length === 0) return;
    let cancelled = false;

    (async () => {
      const {
        forceCenter,
        forceCollide,
        forceLink,
        forceManyBody,
        forceSimulation,
        forceX,
        forceY,
      } = await import("d3-force");

      const radius = Math.min(width, height) * 0.34;
      const clones: PositionedNode[] = nodes.map((node, index) => ({
        ...node,
        x: width / 2 + radius * Math.cos((2 * Math.PI * index) / nodes.length),
        y: height / 2 + radius * Math.sin((2 * Math.PI * index) / nodes.length),
      }));

      const links: SimulationEdge[] = edges.map((edge) => ({
        source: edge.source,
        target: edge.target,
        score: edge.score,
      }));

      const simulation = forceSimulation<PositionedNode>(clones)
        .force(
          "link",
          forceLink<PositionedNode, SimulationEdge>(links)
            .id((node) => node.id)
            .distance(55)
            .strength(0.38)
        )
        .force("charge", forceManyBody().strength(-190))
        .force("center", forceCenter(width / 2, height / 2))
        .force("x", forceX(width / 2).strength(0.04))
        .force("y", forceY(height / 2).strength(0.04))
        .force("collide", forceCollide(26))
        .stop();

      for (let tick = 0; tick < 280; tick++) simulation.tick();
      if (cancelled) return;

      setPositions(
        clones.map((node) => ({
          ...node,
          x: Math.max(18, Math.min(width - 18, node.x ?? width / 2)),
          y: Math.max(18, Math.min(height - 18, node.y ?? height / 2)),
        }))
      );
    })();

    return () => {
      cancelled = true;
    };
  }, [nodes, edges, width, height, visible]);

  const byId = useMemo(() => new Map(positions.map((node) => [node.id, node])), [positions]);
  const selectedNode = selected ? byId.get(selected) : null;
  const neighbors = useMemo(() => {
    if (!selected) return [];
    return edges
      .filter((edge) => edge.source === selected || edge.target === selected)
      .map((edge) => {
        const otherId = edge.source === selected ? edge.target : edge.source;
        return { node: byId.get(otherId), score: edge.score };
      })
      .filter((entry) => entry.node)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8);
  }, [selected, edges, byId]);

  return (
    <div ref={containerRef} className="relative">
      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Protein association network with ${nodes.length} nodes and ${edges.length} edges`}
        className="overflow-visible"
      >
        <g>
          {edges.map((edge) => {
            const source = byId.get(edge.source);
            const target = byId.get(edge.target);
            if (!source || !target) return null;
            const active = selected === edge.source || selected === edge.target;
            return (
              <line
                key={`${edge.source}-${edge.target}`}
                x1={source.x}
                y1={source.y}
                x2={target.x}
                y2={target.y}
                stroke="currentColor"
                strokeWidth={active ? 1.6 : 0.8}
                className={cn(
                  "transition-opacity",
                  active ? "text-primary opacity-80" : "text-muted-foreground opacity-20"
                )}
              />
            );
          })}
        </g>
        <g>
          {positions.map((node) => {
            const active = selected === node.id;
            return (
              <g
                key={node.id}
                transform={`translate(${node.x},${node.y})`}
                onClick={() => setSelected(active ? null : node.id)}
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label={`${node.name}${node.isInput ? " input gene" : " network neighbour"}`}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setSelected(active ? null : node.id);
                  }
                }}
              >
                <circle
                  r={node.isInput ? 8 : 6}
                  className={cn(
                    "transition-colors",
                    active
                      ? "fill-primary stroke-primary"
                      : node.isInput
                        ? "fill-primary/80 stroke-primary"
                        : "fill-card stroke-muted-foreground/50"
                  )}
                  strokeWidth={1.2}
                />
                <text
                  y={-11}
                  textAnchor="middle"
                  stroke="var(--background)"
                  strokeWidth={2.5}
                  style={{ paintOrder: "stroke" }}
                  className={cn(
                    "pointer-events-none select-none font-mono text-[9px]",
                    node.isInput ? "fill-foreground" : "fill-muted-foreground"
                  )}
                >
                  {node.name}
                </text>
              </g>
            );
          })}
        </g>
      </svg>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-primary" aria-hidden /> input gene
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full border border-muted-foreground/50 bg-card" aria-hidden /> STRING neighbour
        </span>
        <span>edge opacity ∝ association score</span>
      </div>

      {(!visible || (nodes.length > 0 && positions.length === 0)) && (
        <div
          className="absolute inset-x-0 top-0 flex items-center justify-center rounded-md border border-dashed text-[10px] text-muted-foreground"
          style={{ height }}
        >
          {visible ? "Laying out network…" : "Network loads when in view"}
        </div>
      )}

      {selectedNode && (
        <div className="mt-3 rounded-md border bg-muted/30 p-3">
          <div className="flex items-center justify-between">
            <p className="font-mono text-[12px] font-medium">{selectedNode.name}</p>
            <span className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
              {selectedNode.isInput ? "input" : "neighbour"}
            </span>
          </div>
          <ul className="mt-2 grid gap-1 sm:grid-cols-2">
            {neighbors.map((entry) => (
              <li key={entry.node!.id} className="flex items-center justify-between gap-2 font-mono text-[10px]">
                <span>{entry.node!.name}</span>
                <span className="text-muted-foreground">{entry.score.toFixed(3)}</span>
              </li>
            ))}
          </ul>
          <a
            href={`https://string-db.org/network/9606.${encodeURIComponent(selectedNode.name)}`}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-block text-[10px] text-primary underline decoration-primary/30 underline-offset-2"
          >
            Open in STRING
          </a>
        </div>
      )}
    </div>
  );
}
