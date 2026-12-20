import { useState } from "react";
import { Link } from "react-router-dom";
import { useReducedMotion } from "framer-motion";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, AreaChart, Area,
} from "recharts";
import { ENGINES } from "./engines.js";
import { analyze, saveHistory, clearHistory, uid, useHistory } from "./api.js";
import { GlassCard, PageHead, Loader, ErrorBox, UploadZone, Report, useHealth } from "./components.jsx";

const STEPS = ["Initialising scan", "Reading your input", "Consulting Gemini", "Structuring the report"];
const tip = { background: "#0b1a13", border: "1px solid rgba(85,255,154,.3)", borderRadius: 8, color: "#F0FFF5" };

/* ---------------- Overview ---------------- */
export function Overview() {
  const h = useHealth();
  const hist = useHistory();
  const online = h?.ok && h?.geminiConfigured;
  const used = new Set(hist.map((x) => x.engine)).size;
  return (
    <>
      <section className="hero glass gborder">
        <div className="hero-text">
          <span className="tag">Regenerative Intelligence</span>
          <h1>NEXUS AI</h1>
          <p>
            An environmental intelligence command centre. Five AI engines study nature, materials, resources,
            climate and ecosystems, then turn what they find into usable reports.
          </p>
          <div className="row">
            <Link className="btn" to="/world">Enter Nexus World</Link>
            <Link className="btn ghost" to="/network">View engine network</Link>
          </div>
        </div>
        <div className="orb" aria-hidden="true">
          <i /><i /><i /><b />
        </div>
      </section>

      <div className="metrics">
        <GlassCard className="metric"><span>AI core</span><strong className={online ? "ok" : "bad"}>{h === null ? "Checking" : online ? "Online" : !h.ok ? "Server offline" : "Key missing"}</strong></GlassCard>
        <GlassCard className="metric"><span>Analyses run</span><strong>{hist.length}</strong></GlassCard>
        <GlassCard className="metric"><span>Engines used</span><strong>{used} / 5</strong></GlassCard>
        <GlassCard className="metric"><span>Model</span><strong className="small-num">{h?.model || "—"}</strong></GlassCard>
      </div>
      <p className="muted small-text">Counts come from analyses saved in this browser. Nothing here is simulated.</p>

      <h2 className="section-title">AI engines</h2>
      <div className="cards">
        {ENGINES.map((e) => (
          <Link to={e.path} key={e.id} className="engine-card glass">
            <div className="engine-icon">{e.icon}</div>
            <h3>{e.name}</h3>
            <p>{e.short}</p>
            <div className="engine-foot">
              <span className={`status ${online ? "on" : "off"}`}><span className="dot" />{online ? "Ready" : "Unavailable"}</span>
              <span>{hist.filter((x) => x.engine === e.id).length} runs</span>
            </div>
          </Link>
        ))}
      </div>

      <h2 className="section-title">Recent analysis activity</h2>
      {hist.length === 0 ? (
        <GlassCard className="empty"><strong>No analyses yet</strong><span>Run any engine and its results will appear here.</span></GlassCard>
      ) : (
        <GlassCard>
          <ul className="activity">
            {hist.slice(0, 5).map((x) => (
              <li key={x.id}>
                <span className="dot" />
                <div><strong>{x.title}</strong><span className="muted">{ENGINES.find((e) => e.id === x.engine)?.name} · {new Date(x.date).toLocaleString()}</span></div>
              </li>
            ))}
          </ul>
        </GlassCard>
      )}
    </>
  );
}

/* ---------------- Engine page ---------------- */
export function EnginePage({ engine }) {
  const [values, setValues] = useState({});
  const [image, setImage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (engine.image === "required" && !image) return setError("Please upload an image first.");
    for (const f of engine.fields) {
      if (f.required && !(values[f.key] || "").trim()) return setError(`Please fill in: ${f.label}.`);
    }
    setLoading(true);
    try {
      const result = await analyze({
        engine: engine.id,
        inputs: values,
        image: image ? { mimeType: image.mimeType, data: image.data } : null,
      });
      const meta = { id: uid(), date: new Date().toISOString(), engine: engine.id };
      saveHistory({ ...meta, title: result.title || engine.name, result });
      setDone({ result, meta });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <PageHead tag={`${engine.icon}  Engine`} title={engine.name} sub={engine.purpose} />
      {done ? (
        <>
          <div className="row no-print"><button className="btn ghost" onClick={() => { setDone(null); setImage(null); }}>← New analysis</button></div>
          <Report result={done.result} engine={engine} meta={done.meta} />
        </>
      ) : loading ? (
        <GlassCard glow><Loader steps={STEPS} /></GlassCard>
      ) : (
        <form onSubmit={submit} className="glass gborder form">
          {engine.image !== "none" && (
            <div className="field">
              <label>Image {engine.image === "required" ? "(required)" : "(optional)"}</label>
              <UploadZone image={image} onImage={setImage} onError={setError} />
            </div>
          )}
          {engine.fields.map((f) => (
            <div className="field" key={f.key}>
              <label htmlFor={f.key}>{f.label}</label>
              {f.type === "textarea" ? (
                <textarea id={f.key} rows={4} placeholder={f.placeholder} value={values[f.key] || ""} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />
              ) : (
                <input id={f.key} type="text" placeholder={f.placeholder} value={values[f.key] || ""} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />
              )}
            </div>
          ))}
          <ErrorBox message={error} />
          <button className="btn big" type="submit">Run {engine.name} analysis</button>
        </form>
      )}
    </>
  );
}

/* ---------------- Analytics ---------------- */
export function Analytics() {
  const hist = useHistory();
  const [open, setOpen] = useState(null);
  const byEngine = ENGINES.map((e) => ({ name: e.name, runs: hist.filter((x) => x.engine === e.id).length }));
  const days = {};
  [...hist].reverse().forEach((x) => {
    const d = new Date(x.date).toLocaleDateString();
    days[d] = (days[d] || 0) + 1;
  });
  const byDay = Object.entries(days).map(([date, runs]) => ({ date, runs })).slice(-14);
  const selected = hist.find((x) => x.id === open);

  return (
    <>
      <PageHead tag="Live analytics" title="AI Analytics" sub="Computed only from analyses saved in this browser. No sample or simulated numbers are used on this page." />
      {hist.length === 0 ? (
        <GlassCard className="empty"><strong>No data yet</strong><span>Run an engine to start filling these charts.</span><Link className="btn" to="/nature">Run an analysis</Link></GlassCard>
      ) : (
        <>
          <div className="grid-2">
            <GlassCard>
              <h3>Analyses per engine</h3>
              <div className="chart">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byEngine} layout="vertical" margin={{ left: 10 }}>
                    <CartesianGrid stroke="rgba(255,255,255,.06)" />
                    <XAxis type="number" allowDecimals={false} stroke="#91A99A" />
                    <YAxis type="category" dataKey="name" width={140} stroke="#91A99A" tick={{ fontSize: 12 }} />
                    <Tooltip contentStyle={tip} cursor={{ fill: "rgba(85,255,154,.08)" }} />
                    <Bar dataKey="runs" fill="#55FF9A" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </GlassCard>
            <GlassCard>
              <h3>Activity by day</h3>
              <div className="chart">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={byDay}>
                    <CartesianGrid stroke="rgba(255,255,255,.06)" />
                    <XAxis dataKey="date" stroke="#91A99A" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} stroke="#91A99A" />
                    <Tooltip contentStyle={tip} />
                    <Area type="monotone" dataKey="runs" stroke="#00FF88" fill="rgba(0,255,136,.18)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </GlassCard>
          </div>

          <div className="row between">
            <h2 className="section-title">Analysis history</h2>
            <button className="btn ghost small" onClick={() => { clearHistory(); setOpen(null); }}>Clear history</button>
          </div>
          <GlassCard>
            <ul className="activity">
              {hist.map((x) => (
                <li key={x.id}>
                  <span className="dot" />
                  <div><strong>{x.title}</strong><span className="muted">{ENGINES.find((e) => e.id === x.engine)?.name} · {new Date(x.date).toLocaleString()}</span></div>
                  <button className="btn ghost small" onClick={() => setOpen(x.id === open ? null : x.id)}>{x.id === open ? "Hide" : "View"}</button>
                </li>
              ))}
            </ul>
          </GlassCard>
          {selected && <Report result={selected.result} engine={ENGINES.find((e) => e.id === selected.engine)} meta={selected} />}
        </>
      )}
    </>
  );
}

/* ---------------- Engine network ---------------- */
export function NetworkPage() {
  const reduced = useReducedMotion();
  const [sel, setSel] = useState(null);
  const cx = 300, cy = 250, R = 190;
  const nodes = ENGINES.map((e, i) => {
    const a = ((-90 + i * 72) * Math.PI) / 180;
    return { ...e, x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) };
  });
  const active = nodes.find((n) => n.id === sel);
  return (
    <>
      <PageHead tag="Architecture" title="Engine Network" sub="How the five engines connect through the central NEXUS intelligence hub. Select a node to inspect an engine." />
      <div className="grid-net">
        <GlassCard glow className="net-box">
          <svg viewBox="0 0 600 500" role="img" aria-label="Network of the five NEXUS AI engines">
            <defs>
              <radialGradient id="hubg"><stop offset="0%" stopColor="#55FF9A" stopOpacity=".9" /><stop offset="100%" stopColor="#55FF9A" stopOpacity="0" /></radialGradient>
            </defs>
            {nodes.map((n) => (
              <line key={n.id} x1={n.x} y1={n.y} x2={cx} y2={cy} className={`net-line ${sel === n.id ? "on" : ""}`} />
            ))}
            {!reduced &&
              nodes.map((n, i) => (
                <g key={n.id + "p"}>
                  <circle r="3.5" className="particle">
                    <animateMotion dur={`${3 + i * 0.5}s`} repeatCount="indefinite" path={`M${n.x},${n.y} L${cx},${cy}`} />
                  </circle>
                  <circle r="3" className="particle alt">
                    <animateMotion dur={`${3.6 + i * 0.4}s`} repeatCount="indefinite" path={`M${cx},${cy} L${n.x},${n.y}`} />
                  </circle>
                </g>
              ))}
            <circle cx={cx} cy={cy} r="70" fill="url(#hubg)" opacity=".5" />
            <circle cx={cx} cy={cy} r="38" className="hub" />
            <text x={cx} y={cy + 4} textAnchor="middle" className="hub-text">NEXUS</text>
            {nodes.map((n) => (
              <g
                key={n.id}
                className={`node ${sel === n.id ? "on" : ""}`}
                role="button"
                tabIndex={0}
                aria-label={n.name}
                onClick={() => setSel(n.id)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setSel(n.id)}
              >
                <circle cx={n.x} cy={n.y} r="30" />
                <text x={n.x} y={n.y + 6} textAnchor="middle" className="node-icon">{n.icon}</text>
                <text x={n.x} y={n.y + 52} textAnchor="middle" className="node-label">{n.name}</text>
              </g>
            ))}
          </svg>
        </GlassCard>
        <GlassCard className="net-panel">
          {active ? (
            <>
              <span className="tag">{active.icon} Engine</span>
              <h2>{active.name}</h2>
              <p>{active.purpose}</p>
              <h4>Capabilities</h4>
              <ul>{active.capabilities.map((c) => <li key={c}>{c}</li>)}</ul>
              <Link className="btn" to={active.path}>Open {active.name}</Link>
            </>
          ) : (
            <>
              <span className="tag">NEXUS hub</span>
              <h2>Select an engine</h2>
              <p>The hub represents the shared intelligence layer. Click any glowing node to see what that engine does and jump straight into it.</p>
              <p className="muted small-text">The moving particles illustrate the conceptual flow of information between engines.</p>
            </>
          )}
        </GlassCard>
      </div>
    </>
  );
}

export function NotFound() {
  return (
    <GlassCard className="empty">
      <strong>Page not found</strong>
      <span>That area of NEXUS does not exist.</span>
      <Link className="btn" to="/">Back to overview</Link>
    </GlassCard>
  );
}