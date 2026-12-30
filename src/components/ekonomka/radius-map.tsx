import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { Circle, CircleMarker, MapContainer, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";
import type { Tone } from "@/lib/ekonomka/types";
import { SchematicRadar } from "./schematic-radar";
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

function Pick({ onPick }: { onPick?: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(event) {
      if (!onPick) return;
      const node = event.originalEvent?.target;
      if (node instanceof Element && (node.closest(".leaflet-interactive") || node.closest(".leaflet-tooltip") || node.closest(".store-pin"))) return;
      onPick(event.latlng.lat, event.latlng.lng);
    },
  });
  return null;
}

function Frame({ lat, lng, radiusM }: { lat: number; lng: number; radiusM: number }) {
  const map = useMap();
  useEffect(() => {
    const fit = () => {
      map.invalidateSize({ animate: false });
      map.fitBounds(L.latLng(lat, lng).toBounds(radiusM), { padding: [28, 28], animate: false });
    };
    fit();
    const frame = window.requestAnimationFrame(fit);
    const timer = window.setTimeout(fit, 80);
    const later = window.setTimeout(fit, 240);
    const node = map.getContainer();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
    observer?.observe(node);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      window.clearTimeout(later);
      observer?.disconnect();
    };
  }, [lat, lng, radiusM, map]);
  return null;
}

type PinCluster = { id: string; pins: MapPin[]; lat: number; lng: number };

function clusterPins(map: L.Map, pins: MapPin[]): PinCluster[] {
  const clusters: { pins: MapPin[]; x: number; y: number }[] = [];
  for (const pin of pins) {
    const point = map.latLngToContainerPoint([pin.lat, pin.lng]);
    const hit = clusters.find((cluster) => Math.hypot(cluster.x - point.x, cluster.y - point.y) < 46);
    if (!hit) {
      clusters.push({ pins: [pin], x: point.x, y: point.y });
      continue;
    }
    hit.pins.push(pin);
    hit.x = (hit.x * (hit.pins.length - 1) + point.x) / hit.pins.length;
    hit.y = (hit.y * (hit.pins.length - 1) + point.y) / hit.pins.length;
  }
  return clusters.map((cluster) => {
    const lat = cluster.pins.reduce((sum, pin) => sum + pin.lat, 0) / cluster.pins.length;
    const lng = cluster.pins.reduce((sum, pin) => sum + pin.lng, 0) / cluster.pins.length;
    return { id: cluster.pins.map((pin) => pin.id).join("|"), pins: cluster.pins, lat, lng };
  });
}

function PinLayer({ pins, selected, onSelect }: { pins: MapPin[]; selected: string | null; onSelect: (id: string) => void }) {
  const map = useMap();
  const [, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick((value) => value + 1);
    map.on("zoom", bump);
    map.on("zoomend", bump);
    map.on("moveend", bump);
    map.on("resize", bump);
    return () => {
      map.off("zoom", bump);
      map.off("zoomend", bump);
      map.off("moveend", bump);
      map.off("resize", bump);
    };
  }, [map]);
  const clusters = clusterPins(map, pins);
  const labeled = new Set<string>();
  const boxes: { x: number; y: number; w: number; h: number }[] = [];
  for (const cluster of clusters) {
    const focus = cluster.pins.find((pin) => pin.id === selected) ?? cluster.pins[0];
    if (!focus) continue;
    const point = map.latLngToContainerPoint([cluster.lat, cluster.lng]);
    const label = cluster.pins.length > 1 ? `${focus.name} · ${cluster.pins.length}` : focus.name;
    const width = Math.min(168, 24 + label.length * 7.6);
    const box = { x: point.x - width / 2 - 6, y: point.y - 42, w: width + 12, h: 34 };
    const selectedHere = cluster.pins.some((pin) => pin.id === selected);
    const hits = boxes.some((other) => box.x < other.x + other.w && box.x + box.w > other.x && box.y < other.y + other.h && box.y + box.h > other.y);
    if (selectedHere || !hits) {
      labeled.add(cluster.id);
      boxes.push(box);
    }
  }
  return (
    <>
      {clusters.map((cluster) => {
        const focus = cluster.pins.find((pin) => pin.id === selected) ?? cluster.pins[0]!;
        const on = cluster.pins.some((pin) => pin.id === selected);
        const label = cluster.pins.length > 1 ? `${focus.name} · ${cluster.pins.length}` : focus.name;
        return (
          <CircleMarker
            key={cluster.id}
            center={[cluster.lat, cluster.lng]}
            radius={on ? 11 : cluster.pins.length > 1 ? 10 : 8}
            bubblingMouseEvents={false}
            pathOptions={{
              color: on ? "#16324f" : "#fffdf9",
              weight: 2,
              fillColor: TONE_FILL[focus.tone] ?? TONE_FILL.mist,
              fillOpacity: 1,
            }}
            eventHandlers={{
              click: (event) => {
                L.DomEvent.stop(event.originalEvent);
                if (cluster.pins.length > 1 && map.getZoom() < 17) {
                  map.setView([cluster.lat, cluster.lng], Math.min(18, map.getZoom() + 2), { animate: true });
                  return;
                }
                onSelect(focus.id);
              },
            }}
          >
            {labeled.has(cluster.id) ? (
              <Tooltip permanent direction="top" offset={[0, -6]} className={on ? "store-pin store-pin-on" : "store-pin"}>
                {label}
              </Tooltip>
            ) : null}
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

function Tiles({ language, onDown }: { language: string; onDown: () => void }) {
  const [source, setSource] = useState<"google" | "osm">("google");
  const misses = useRef(0);
  const loaded = useRef(false);
  const downRef = useRef(onDown);
  downRef.current = onDown;
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!loaded.current) downRef.current();
    }, 7000);
    const offline = () => downRef.current();
    window.addEventListener("offline", offline);
    if (typeof navigator !== "undefined" && navigator.onLine === false) downRef.current();
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("offline", offline);
    };
  }, [source]);
  if (source === "osm") {
    return (
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
        eventHandlers={{
          tileload: () => {
            loaded.current = true;
          },
          tileerror: () => {
            misses.current += 1;
            if (misses.current >= 3) onDown();
          },
        }}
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
        tileload: () => {
          loaded.current = true;
        },
        tileerror: () => {
          misses.current += 1;
          if (misses.current >= 3) {
            misses.current = 0;
            loaded.current = false;
            setSource("osm");
          }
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
  onFallback,
}: {
  lat: number;
  lng: number;
  radiusKm: number;
  pins: MapPin[];
  selected: string | null;
  onSelect: (id: string) => void;
  onPick?: (lat: number, lng: number) => void;
  language: string;
  onFallback?: (down: boolean) => void;
}) {
  const radiusM = Math.max(100, radiusKm * 1000);
  const [spot, setSpot] = useState({ x: 0, y: 0, r: 0 });
  const [pulse, setPulse] = useState(0);
  const [tilesDown, setTilesDown] = useState(false);
  useEffect(() => {
    setPulse((n) => n + 1);
  }, [lat, lng, radiusM]);
  useEffect(() => {
    onFallback?.(tilesDown);
  }, [tilesDown, onFallback]);
  const size = spot.r * 2;
  if (tilesDown) {
    return <SchematicRadar lat={lat} lng={lng} radiusKm={radiusKm} pins={pins} selected={selected} onSelect={onSelect} onPick={onPick} />;
  }
  return (
    <div className="radius-map relative overflow-hidden rounded-card border border-line" style={{ height: "20rem", minHeight: "20rem" }}>
      <MapContainer center={[lat, lng]} zoom={13} scrollWheelZoom={false} style={{ height: "20rem", width: "100%" }}>
        <QuietAttribution />
        <Tiles language={language} onDown={() => setTilesDown(true)} />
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
