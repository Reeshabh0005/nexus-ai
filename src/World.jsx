import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Line, Stars } from "@react-three/drei";
import { useReducedMotion } from "framer-motion";
import * as THREE from "three";
import { feature, mesh } from "topojson-client";
import { geoContains, geoEquirectangular, geoPath } from "d3-geo";
import worldData from "world-atlas/countries-110m.json";
import { ENGINES } from "./engines.js";
import { PageHead, GlassCard } from "./components.jsx";
import { loadLive } from "./liveData.js";

const LAYERS = [
  { id: "bio", label: "Biodiversity", engine: "nature", color: "#55FF9A", about: "Areas of high biological interest, relevant to Nature Code." },
  { id: "mat", label: "Circular materials", engine: "material", color: "#B1FFD0", about: "Industrial hubs where material recovery matters, relevant to Material Time Machine." },
  { id: "res", label: "Resource networks", engine: "resource", color: "#00FF88", about: "Trade and resource exchange hubs, relevant to Resource Twin." },
  { id: "thermal", label: "Thermal environments", engine: "thermal", color: "#FFD36B", about: "Hot-climate regions where passive cooling matters, relevant to Thermal Earth." },
  { id: "eco", label: "Ecosystem restoration", engine: "ecosystem", color: "#6BD7FF", about: "Landscapes where restoration is often studied, relevant to Ecosystem Rebirth." },
  { id: "events", label: "Natural events (NASA)", engine: "ecosystem", color: "#FF8A5B", about: "Open natural events tracked by NASA, such as wildfires and storms." },
];

// Illustrative markers only. Positions are real coordinates, but they carry NO live measurements.
const SITES = [
  { name: "Amazon Basin", lat: -3, lon: -60, layer: "bio" },
  { name: "Congo Basin", lat: -1, lon: 23, layer: "bio" },
  { name: "Borneo", lat: 1, lon: 114, layer: "bio" },
  { name: "Rotterdam", lat: 51.9, lon: 4.5, layer: "mat" },
  { name: "Shenzhen", lat: 22.5, lon: 114, layer: "mat" },
  { name: "Detroit", lat: 42.3, lon: -83, layer: "mat" },
  { name: "Singapore", lat: 1.3, lon: 103.8, layer: "res" },
  { name: "Hamburg", lat: 53.5, lon: 10, layer: "res" },
  { name: "Houston", lat: 29.7, lon: -95.4, layer: "res" },
  { name: "Dubai", lat: 25.2, lon: 55.3, layer: "thermal" },
  { name: "Phoenix", lat: 33.4, lon: -112, layer: "thermal" },
  { name: "Delhi", lat: 28.6, lon: 77.2, layer: "thermal" },
  { name: "Great Barrier Reef", lat: -18, lon: 147, layer: "eco" },
  { name: "Sahel", lat: 13, lon: 2, layer: "eco" },
  { name: "Madagascar", lat: -19, lon: 47, layer: "eco" },
];

/* ---------- Real world geometry ---------- */
const landFeature = feature(worldData, worldData.objects.land);
const countryFeatures = feature(worldData, worldData.objects.countries).features;
const bordersMesh = mesh(worldData, worldData.objects.countries);

const ll2v = (lat, lon, r = 1) => {
  const la = (lat * Math.PI) / 180, lo = (lon * Math.PI) / 180;
  return new THREE.Vector3(r * Math.cos(la) * Math.sin(lo), r * Math.sin(la), r * Math.cos(la) * Math.cos(lo));
};

function countryAt(lat, lon) {
  const f = countryFeatures.find((c) => geoContains(c, [lon, lat]));
  return f?.properties?.name || null;
}

function buildLandMask() {
  const W = 1440, H = 720;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  const proj = geoEquirectangular().scale(W / (2 * Math.PI)).translate([W / 2, H / 2]);
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  geoPath(proj, ctx)(landFeature);
  ctx.fill();
  return { data: ctx.getImageData(0, 0, W, H).data, W, H };
}

function useEarthGeometry() {
  return useMemo(() => {
    // Land dots: sample a fibonacci sphere against the real land mask
    const { data, W, H } = buildLandMask();
    const N = 16000, land = [];
    const phi = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i++) {
      const y = 1 - (2 * (i + 0.5)) / N;
      const rad = Math.sqrt(1 - y * y);
      const th = phi * i;
      const x = Math.cos(th) * rad, z = Math.sin(th) * rad;
      const lat = (Math.asin(y) * 180) / Math.PI;
      const lon = (Math.atan2(x, z) * 180) / Math.PI;
      const px = Math.min(W - 1, Math.max(0, Math.floor(((lon + 180) / 360) * W)));
      const py = Math.min(H - 1, Math.max(0, Math.floor(((90 - lat) / 180) * H)));
      if (data[(py * W + px) * 4] > 128) land.push(x, y, z);
    }
    const landGeo = new THREE.BufferGeometry();
    landGeo.setAttribute("position", new THREE.Float32BufferAttribute(land, 3));

    // Coastlines and country borders
    const b = [];
    for (const line of bordersMesh.coordinates) {
      for (let i = 0; i < line.length - 1; i++) {
        const p = ll2v(line[i][1], line[i][0], 1.004);
        const q = ll2v(line[i + 1][1], line[i + 1][0], 1.004);
        b.push(p.x, p.y, p.z, q.x, q.y, q.z);
      }
    }
    const borderGeo = new THREE.BufferGeometry();
    borderGeo.setAttribute("position", new THREE.Float32BufferAttribute(b, 3));

    // Faint latitude / longitude grid
    const g = [];
    for (let lat = -60; lat <= 60; lat += 30) {
      for (let lon = 0; lon < 360; lon += 5) {
        const p = ll2v(lat, lon, 1.001), q = ll2v(lat, lon + 5, 1.001);
        g.push(p.x, p.y, p.z, q.x, q.y, q.z);
      }
    }
    for (let lon = 0; lon < 360; lon += 30) {
      for (let lat = -90; lat < 90; lat += 5) {
        const p = ll2v(lat, lon, 1.001), q = ll2v(lat + 5, lon, 1.001);
        g.push(p.x, p.y, p.z, q.x, q.y, q.z);
      }
    }
    const gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute("position", new THREE.Float32BufferAttribute(g, 3));

    return { landGeo, borderGeo, gridGeo };
  }, []);
}

function Ring({ radius, tilt, speed, reduced }) {
  const ref = useRef();
  useFrame((_, d) => { if (!reduced && ref.current) ref.current.rotation.z += d * speed; });
  return (
    <group rotation={[tilt, 0, 0]}>
      <mesh><torusGeometry args={[radius, 0.0035, 8, 180]} /><meshBasicMaterial color="#55FF9A" transparent opacity={0.35} /></mesh>
      <group ref={ref}><mesh position={[radius, 0, 0]}><sphereGeometry args={[0.02, 12, 12]} /><meshBasicMaterial color="#B1FFD0" /></mesh></group>
    </group>
  );
}

function Marker({ site, color, selected, onSelect, reduced }) {
  const pos = useMemo(() => ll2v(site.lat, site.lon, 1.012), [site]);
  const halo = useRef();
  useFrame(({ clock }) => { if (halo.current && !reduced) halo.current.scale.setScalar(1 + 0.35 * Math.sin(clock.elapsedTime * 2 + site.lat)); });
  return (
    <group position={pos}>
      <mesh
        onClick={(e) => { e.stopPropagation(); onSelect(site.name); }}
        onPointerOver={() => (document.body.style.cursor = "pointer")}
        onPointerOut={() => (document.body.style.cursor = "")}
      >
        <sphereGeometry args={[selected ? 0.026 : 0.017, 16, 16]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <mesh ref={halo}><sphereGeometry args={[0.033, 16, 16]} /><meshBasicMaterial color={color} transparent opacity={0.2} /></mesh>
    </group>
  );
}

function Arc({ a, b, color, reduced }) {
  const { curve, pts } = useMemo(() => {
    const va = ll2v(a.lat, a.lon, 1.012), vb = ll2v(b.lat, b.lon, 1.012);
    const mid = va.clone().add(vb).multiplyScalar(0.5).normalize().multiplyScalar(1 + va.distanceTo(vb) * 0.45);
    const c = new THREE.QuadraticBezierCurve3(va, mid, vb);
    return { curve: c, pts: c.getPoints(40) };
  }, [a, b]);
  const ref = useRef();
  useFrame(({ clock }) => {
    if (ref.current) ref.current.position.copy(curve.getPoint(reduced ? 0.5 : (clock.elapsedTime * 0.25) % 1));
  });
  return (
    <>
      <Line points={pts} color={color} lineWidth={1} transparent opacity={0.55} />
      <mesh ref={ref}><sphereGeometry args={[0.011, 8, 8]} /><meshBasicMaterial color={color} /></mesh>
    </>
  );
}

function Globe({ visible, selected, onSelect, reduced }) {
  const { landGeo, borderGeo, gridGeo } = useEarthGeometry();
  const arcs = [];
  LAYERS.forEach((l) => {
    // Connect only demo markers within a layer. Live points are not linked.
    const s = visible.filter((x) => x.layer === l.id && !x.live);
    for (let i = 0; i < s.length - 1; i++) arcs.push({ a: s[i], b: s[i + 1], color: l.color, key: `${l.id}${i}` });
  });
  const colorOf = (id) => LAYERS.find((l) => l.id === id)?.color || "#55FF9A";
  return (
    <group>
      <mesh><sphereGeometry args={[0.985, 64, 64]} /><meshBasicMaterial color="#04100b" /></mesh>
      <mesh><sphereGeometry args={[1.12, 48, 48]} /><meshBasicMaterial color="#55FF9A" transparent opacity={0.07} side={THREE.BackSide} /></mesh>
      <lineSegments geometry={gridGeo}><lineBasicMaterial color="#55FF9A" transparent opacity={0.08} /></lineSegments>
      <points geometry={landGeo}><pointsMaterial color="#2fbf74" size={0.009} sizeAttenuation transparent opacity={0.85} /></points>
      <lineSegments geometry={borderGeo}><lineBasicMaterial color="#8dffbd" transparent opacity={0.85} /></lineSegments>
      <Ring radius={1.35} tilt={1.1} speed={0.5} reduced={reduced} />
      <Ring radius={1.6} tilt={0.4} speed={-0.35} reduced={reduced} />
      {arcs.map((x) => <Arc key={x.key} a={x.a} b={x.b} color={x.color} reduced={reduced} />)}
      {visible.map((s) => (
        <Marker key={s.name} site={s} color={colorOf(s.layer)} selected={selected === s.name} onSelect={onSelect} reduced={reduced} />
      ))}
    </group>
  );
}

export default function World() {
  const reduced = useReducedMotion();
  const [active, setActive] = useState(() => new Set(LAYERS.map((l) => l.id)));
  const [selected, setSelected] = useState(null);
  const [liveOn, setLiveOn] = useState(false);
  const [live, setLive] = useState({ sites: [], errors: [], loading: false });

  const toggle = (id) =>
    setActive((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  useEffect(() => {
    if (!liveOn) return;
    let on = true;
    setLive((s) => ({ ...s, loading: true }));
    loadLive().then((r) => on && setLive({ ...r, loading: false }));
    return () => {
      on = false;
    };
  }, [liveOn]);

  const pool = liveOn
    ? [...live.sites, ...SITES.filter((s) => s.layer === "mat" || s.layer === "res")]
    : SITES;
  const visible = pool.filter((s) => active.has(s.layer));
  const site = visible.find((s) => s.name === selected);
  const layer = site && LAYERS.find((l) => l.id === site.layer);
  const engine = layer && ENGINES.find((e) => e.id === layer.engine);
  const country = useMemo(() => (site ? countryAt(site.lat, site.lon) : null), [site]);

  return (
    <>
      <PageHead tag="Planetary view" title="Nexus World" sub="Drag to rotate, scroll to zoom, click a marker for details." />
      <div className="world">
        <div className="world-canvas glass gborder">
          <Canvas camera={{ position: [0, 0.6, 3.2], fov: 45 }} dpr={[1, 2]} onPointerMissed={() => setSelected(null)}>
            <Stars radius={60} depth={30} count={1500} factor={3} fade speed={reduced ? 0 : 1} />
            <Globe visible={visible} selected={selected} onSelect={setSelected} reduced={reduced} />
            <OrbitControls enablePan={false} minDistance={1.8} maxDistance={6} autoRotate={!reduced && !selected} autoRotateSpeed={0.5} />
          </Canvas>
          <div className="world-badge">
            {liveOn
              ? "LIVE DATA: Open-Meteo · GBIF · NASA EONET (materials and resources = demo)"
              : "SAMPLE / DEMO MARKERS · NOT LIVE DATA"}
          </div>
        </div>
        <aside className="world-side">
          <GlassCard>
            <h3>Intelligence layers</h3>
            <div className="layers">
              {LAYERS.map((l) => (
                <button key={l.id} className={`layer ${active.has(l.id) ? "on" : ""}`} onClick={() => toggle(l.id)} aria-pressed={active.has(l.id)}>
                  <span className="swatch" style={{ background: l.color }} />{l.label}
                </button>
              ))}
            </div>
            <button className="btn big" style={{ marginTop: ".8rem" }} onClick={() => setLiveOn((v) => !v)}>
              {live.loading ? "Loading…" : liveOn ? "Switch to demo data" : "Load live data"}
            </button>
            {liveOn && live.errors.map((m, i) => <p key={i} className="muted small-text">⚠ {m}</p>)}
          </GlassCard>
          <GlassCard>
            {site ? (
              <>
                <span className="tag">{layer.label}</span>
                <h3>{site.title || site.name}</h3>
                <p className="muted small-text">
                  {country || "Open ocean or coastline"} · {site.lat.toFixed(2)}°, {site.lon.toFixed(2)}°
                </p>
                <p>{site.detail || layer.about}</p>
                <p className="muted small-text">
                  {site.live ? `Source: ${site.source}` : "Illustrative marker. No live measurements are attached to it."}
                </p>
                <Link className="btn" to={engine.path}>Open {engine.name}</Link>
              </>
            ) : (
              <>
                <h3>No marker selected</h3>
                <p className="muted">Click a glowing point on the globe. Lines connect demo markers within the same layer.</p>
              </>
            )}
          </GlassCard>
        </aside>
      </div>
    </>
  );
}