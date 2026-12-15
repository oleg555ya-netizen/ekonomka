import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import { Circle, CircleMarker, MapContainer, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";
import type { Tone } from "@/lib/ekonomka/types";
import "leaflet/dist/leaflet.css";

const TONE_FILL: Record<Tone, string> = {
  navy: "#16324f",
  teal: "#1a6b72",
  persimmon: "#9a3d16",
  sand: "#c4a15a",
  mist: "#5f8f8c",
};

export type MapPin = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  tone: Tone;
  count: number;
};

function Pick({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(event) {
      onPick(event.latlng.lat, event.latlng.lng);
    },
  });
  return null;
}

function Frame({ lat, lng, radiusM }: { lat: number; lng: number; radiusM: number }) {
  const map = useMap();
  useEffect(() => {
    const fit = () => {
      map.invalidateSize();
      map.fitBounds(L.latLng(lat, lng).toBounds(radiusM), { padding: [28, 28], animate: false });
    };
    fit();
    const timer = window.setTimeout(fit, 80);
    return () => window.clearTimeout(timer);
  }, [lat, lng, radiusM, map]);
  return null;
}

function PinLayer({ pins, selected, onSelect }: { pins: MapPin[]; selected: string | null; onSelect: (id: string) => void }) {
  const map = useMap();
  const [tick, setTick] = useState(0);
  useMapEvents({
    zoomend() {
      setTick((n) => n + 1);
    },
    moveend() {
      setTick((n) => n + 1);
    },
  });
  const groups = useMemo(() => {
    const points = pins.map((pin) => ({ pin, pt: map.latLngToContainerPoint([pin.lat, pin.lng]) }));
    const used = new Set<number>();
    const next: { lat: number; lng: number; pins: MapPin[] }[] = [];
    points.forEach((point, index) => {
      if (used.has(index)) return;
      const bucket = [point];
      used.add(index);
      points.forEach((other, otherIndex) => {
        if (used.has(otherIndex)) return;
        const dx = point.pt.x - other.pt.x;
        const dy = point.pt.y - other.pt.y;
        if (dx * dx + dy * dy < 44 * 44) {
          used.add(otherIndex);
          bucket.push(other);
        }
      });
      next.push({
        lat: bucket.reduce((sum, item) => sum + item.pin.lat, 0) / bucket.length,
        lng: bucket.reduce((sum, item) => sum + item.pin.lng, 0) / bucket.length,
        pins: bucket.map((item) => item.pin),
      });
    });
    return next;
    // tick refreshes pixel positions after pan and zoom
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pins, map, tick]);
  return (
    <>
      {groups.map((group) => {
        const many = group.pins.length > 1;
        const pin = group.pins[0]!;
        const on = group.pins.some((item) => item.id === selected);
        const label = many ? String(group.pins.length) : `${pin.name}${pin.count ? ` · ${pin.count}` : ""}`;
        return (
          <CircleMarker
            key={group.pins.map((item) => item.id).join("|")}
            center={[group.lat, group.lng]}
            radius={many ? 13 : on ? 11 : 8}
            bubblingMouseEvents={false}
            pathOptions={{
              color: on ? "#16324f" : "#fffdf9",
              weight: 2,
              fillColor: many ? "#1a6b72" : TONE_FILL[pin.tone] ?? TONE_FILL.mist,
              fillOpacity: 1,
            }}
            eventHandlers={{
              click: () => {
                if (!many) {
                  onSelect(pin.id);
                  return;
                }
                map.fitBounds(L.latLngBounds(group.pins.map((item) => [item.lat, item.lng])), { padding: [36, 36], maxZoom: 16 });
              },
            }}
          >
            <Tooltip permanent direction="top" offset={[0, -6]} className={on ? "store-pin store-pin-on" : "store-pin"}>
              {label}
            </Tooltip>
          </CircleMarker>
        );
      })}
    </>
  );
}

function QuietAttribution() {
  const map = useMap();
  useEffect(() => {
    map.attributionControl?.setPrefix("");
  }, [map]);
  return null;
}

function Tiles({ language }: { language: string }) {
  const [source, setSource] = useState<"google" | "osm">("google");
  const misses = useRef(0);
  if (source === "osm") {
    return (
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
      />
    );
  }
  return (
    <TileLayer
      attribution="&copy; Google"
      url={`https://mt{s}.google.com/vt/lyrs=m&hl=${encodeURIComponent(language)}&x={x}&y={y}&z={z}`}
      subdomains={["0", "1", "2", "3"]}
      maxZoom={20}
      eventHandlers={{
        tileerror: () => {
          misses.current += 1;
          if (misses.current >= 3) setSource("osm");
        },
      }}
    />
  );
}

function ScanProbe({
  lat,
  lng,
  radiusM,
  onSpot,
}: {
  lat: number;
  lng: number;
  radiusM: number;
  onSpot: (spot: { x: number; y: number; r: number }) => void;
}) {
  const map = useMap();
  useEffect(() => {
    const place = () => {
      const center = map.latLngToContainerPoint([lat, lng]);
      const metersPerDeg = 111_320 * Math.cos((lat * Math.PI) / 180);
      const lngEdge = lng + radiusM / (metersPerDeg || 1);
      const edge = map.latLngToContainerPoint([lat, lngEdge]);
      onSpot({ x: center.x, y: center.y, r: Math.max(18, Math.abs(edge.x - center.x)) });
    };
    place();
    map.on("move", place);
    map.on("zoom", place);
    map.on("resize", place);
    return () => {
      map.off("move", place);
      map.off("zoom", place);
      map.off("resize", place);
    };
  }, [map, lat, lng, radiusM, onSpot]);
  return null;
}

export function RadiusMap({
  lat,
  lng,
  radiusKm,
  pins,
  selected,
  onSelect,
  onPick,
  language,
}: {
  lat: number;
  lng: number;
  radiusKm: number;
  pins: MapPin[];
  selected: string | null;
  onSelect: (id: string) => void;
  onPick: (lat: number, lng: number) => void;
  language: string;
}) {
  const radiusM = Math.max(100, radiusKm * 1000);
  const [spot, setSpot] = useState({ x: 0, y: 0, r: 0 });
  const [pulse, setPulse] = useState(0);
  useEffect(() => {
    setPulse((n) => n + 1);
  }, [lat, lng, radiusM]);
  const size = spot.r * 2;
  return (
    <div className="radius-map relative h-80 overflow-hidden rounded-card border border-line">
      <MapContainer center={[lat, lng]} zoom={13} scrollWheelZoom={false} style={{ height: "100%", width: "100%" }}>
        <QuietAttribution />
        <Tiles language={language} />
        <Pick onPick={onPick} />
        <Frame lat={lat} lng={lng} radiusM={radiusM} />
        <ScanProbe lat={lat} lng={lng} radiusM={radiusM} onSpot={setSpot} />
        <Circle
          center={[lat, lng]}
          radius={radiusM}
          interactive={false}
          pathOptions={{ color: "#1a6b72", weight: 2, fillColor: "#1a6b72", fillOpacity: 0.22, className: "radar-radius" }}
        />
        <CircleMarker
          center={[lat, lng]}
          radius={7}
          interactive={false}
          pathOptions={{ color: "#fffdf9", weight: 2, fillColor: "#9a3d16", fillOpacity: 1 }}
        />
        <PinLayer pins={pins} selected={selected} onSelect={onSelect} />
      </MapContainer>
      {spot.r > 0 ? (
        <svg
          key={pulse}
          className="radar-scan pointer-events-none absolute"
          width={size}
          height={size}
          viewBox="0 0 100 100"
          aria-hidden
          style={{ left: spot.x - spot.r, top: spot.y - spot.r }}
        >
          <circle className="radar-pulse" cx="50" cy="50" r="46" />
        </svg>
      ) : null}
    </div>
  );
}
