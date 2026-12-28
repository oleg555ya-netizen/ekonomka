import type { Tone } from "@/lib/ekonomka/types";

const TONE_FILL: Record<Tone, string> = {
  navy: "var(--color-ink)",
  teal: "var(--color-primary)",
  persimmon: "var(--color-accent)",
  sand: "var(--color-primary)",
  mist: "var(--color-primary)",
};

export type RadarPin = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  tone: Tone;
  count: number;
};

function project(lat: number, lng: number, pinLat: number, pinLng: number, radiusKm: number) {
  const metersPerDeg = 111_320;
  const east = (pinLng - lng) * metersPerDeg * Math.cos((lat * Math.PI) / 180);
  const north = (pinLat - lat) * metersPerDeg;
  const span = Math.max(radiusKm, 0.5) * 1000;
  const scale = 42 / span;
  return {
    x: 50 + east * scale,
    y: 50 - north * scale,
  };
}

function labelBox(x: number, y: number, name: string) {
  const width = Math.min(28, 4 + name.length * 1.55);
  return { x: x - width / 2, y: y - 8.2, w: width, h: 4.4 };
}

function overlaps(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function SchematicRadar({
  lat,
  lng,
  radiusKm,
  pins,
  selected,
  onSelect,
  onPick,
}: {
  lat: number;
  lng: number;
  radiusKm: number;
  pins: RadarPin[];
  selected: string | null;
  onSelect: (id: string) => void;
  onPick?: (lat: number, lng: number) => void;
}) {
  const placed = pins.map((pin) => ({ pin, point: project(lat, lng, pin.lat, pin.lng, radiusKm) }));
  const labeled = new Set<string>();
  const boxes: { x: number; y: number; w: number; h: number }[] = [];
  const order = [...placed].sort((a, b) => Number(b.pin.id === selected) - Number(a.pin.id === selected));
  for (const row of order) {
    const box = labelBox(row.point.x, row.point.y, row.pin.name);
    const selectedHere = row.pin.id === selected;
    if (selectedHere || !boxes.some((other) => overlaps(box, other))) {
      labeled.add(row.pin.id);
      boxes.push(box);
    }
  }
  return (
    <div className="relative h-80 overflow-hidden rounded-card border border-line bg-primary-soft">
      <svg
        viewBox="0 0 100 100"
        className="h-full w-full text-primary"
        role="img"
        onClick={(event) => {
          if (!onPick) return;
          const box = event.currentTarget.getBoundingClientRect();
          if (!box.width || !box.height) return;
          const x = ((event.clientX - box.left) / box.width) * 100;
          const y = ((event.clientY - box.top) / box.height) * 100;
          const span = Math.max(radiusKm, 0.5) * 1000;
          const east = ((x - 50) / 42) * span;
          const north = ((50 - y) / 42) * span;
          const nextLat = lat + north / 111_320;
          const nextLng = lng + east / (111_320 * Math.cos((lat * Math.PI) / 180) || 1);
          if (Number.isFinite(nextLat) && Number.isFinite(nextLng)) onPick(nextLat, nextLng);
        }}
      >
        <circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" strokeWidth="0.8" />
        <circle cx="50" cy="50" r="28" fill="none" stroke="currentColor" strokeWidth="0.5" opacity="0.7" />
        <circle cx="50" cy="50" r="14" fill="none" stroke="currentColor" strokeWidth="0.5" opacity="0.55" />
        <circle cx="50" cy="50" r="2.2" fill="var(--color-accent)" />
        {placed.map(({ pin, point }) => {
          const on = pin.id === selected;
          return (
            <g
              key={pin.id}
              className="cursor-pointer"
              onClick={(event) => {
                event.stopPropagation();
                onSelect(pin.id);
              }}
            >
              <circle cx={point.x} cy={point.y} r={on ? 3.4 : 2.4} fill={TONE_FILL[pin.tone] ?? "var(--color-primary)"} stroke="var(--color-paper)" strokeWidth="0.6" />
              {labeled.has(pin.id) ? (
                <text x={point.x} y={point.y - 4.2} textAnchor="middle" fontSize="3.1" fontWeight="700" fill="var(--color-ink)">{pin.name}</text>
              ) : null}
              <title>{pin.name}</title>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
