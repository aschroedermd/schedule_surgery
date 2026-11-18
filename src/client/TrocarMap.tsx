import type { MouseEvent } from "react";
import { TROCAR_MAP_POSITION_LABELS, type PreferenceItem, type TrocarPlacement, type TrocarMapPosition } from "../shared/casePreferences";

type Point = Pick<TrocarPlacement, "x" | "y">;
interface MapProps {
  items: PreferenceItem[];
  position?: TrocarMapPosition;
  numbers?: Map<string, number>;
  selectedId?: string;
  onSelect?: (id: string) => void;
  onPlace?: (point: Point) => void;
}

export function TrocarMap({ items, position = "supine", numbers, selectedId, onSelect, onPlace }: MapProps) {
  const lateral = position !== "supine";
  const left = position === "left-lateral";
  function place(event: MouseEvent<HTMLDivElement>) {
    if (!onPlace) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const percent = (offset: number, size: number) => Math.max(0, Math.min(100, Math.round(100 * offset / size)));
    onPlace({ x: percent(event.clientX - rect.left, rect.width), y: percent(event.clientY - rect.top, rect.height) });
  }
  return <div className="cp-port-map" onClick={place} data-editable={Boolean(onPlace)} data-position={position}>
    <svg viewBox="0 0 300 220" preserveAspectRatio="none" role="img" aria-label={lateral ? `${TROCAR_MAP_POSITION_LABELS[position]}, with costal margin, pelvis, umbilicus and spine landmarks` : "Anterior abdomen with costal margins, umbilicus and ASIS to pubis landmarks"}>
      {lateral ? <g transform={left ? "translate(300 0) scale(-1 1)" : undefined} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M46 62 C90 110 128 118 157 101 C186 84 213 64 236 38" />
        <path d="M46 202 C70 161 114 137 135 147 C167 162 203 188 235 206" />
        <path d="M252 52 L252 197" />
        <circle cx="53" cy="126" r="2.6" fill="currentColor" stroke="none" />
      </g> : <g fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
        <path d="M36 72 Q76 53 120 20 M180 20 Q224 53 264 72" />
        <path d="M40 156 Q82 184 128 206 M172 206 Q218 184 260 156" />
        <path d="M145 108 Q150 119 155 108" />
      </g>}
      <g fill="currentColor" fontSize="10" textAnchor="middle">
        <text x="41" y="15">{lateral ? left ? "Posterior" : "Anterior" : "Patient R"}</text><text x="259" y="15">{lateral ? left ? "Anterior" : "Posterior" : "Patient L"}</text>
      </g>
    </svg>
    {items.map((item, i) => item.port && <button type="button" key={item.id}
      className="cp-port-pin" aria-label={`Port ${numbers?.get(item.id) ?? i + 1}, ${item.preferences[0] || "unnamed trocar"}`}
      aria-pressed={item.id === selectedId} style={{ left: item.port.x + "%", top: item.port.y + "%" }}
      onClick={(event) => { event.stopPropagation(); onSelect?.(item.id); }}>{numbers?.get(item.id) ?? i + 1}</button>)}
  </div>;
}

export function PortFields({ port, change }: { port: TrocarPlacement; change: (port: TrocarPlacement) => void }) {
  return <div className="cp-port-fields">
    <label>Initial instrument<input value={port.initial} maxLength={500} placeholder="Camera, grasper, or other instrument" onChange={(event) => change({ ...port, initial: event.target.value })} /></label>
    <div className="cp-field-grid">{(["x", "y"] as const).map((axis) => <label key={axis}>{axis === "x" ? "Horizontal position" : "Vertical position"}
      <input type="range" min={0} max={100} step={1} value={port[axis]} onChange={(event) => change({ ...port, [axis]: Number(event.target.value) })} />
    </label>)}</div>
  </div>;
}
