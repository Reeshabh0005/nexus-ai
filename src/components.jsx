import { useEffect, useRef, useState } from "react";
import { health } from "./api.js";

export function useHealth() {
  const [h, setH] = useState(null);
  useEffect(() => {
    let on = true;
    const run = () =>
      health()
        .then((d) => on && setH(d))
        .catch(() => on && setH({ ok: false }));
    run();
    const t = setInterval(run, 15000);
    return () => {
      on = false;
      clearInterval(t);
    };
  }, []);
  return h;
}

export function StatusPill() {
  const h = useHealth();
  const state = h === null ? "checking" : !h.ok ? "offline" : !h.geminiConfigured ? "nokey" : "online";
  const label = { checking: "Checking…", offline: "Server offline", nokey: "Gemini key missing", online: "Systems online" }[state];
  return (
    <div className={`pill ${state}`}>
      <span className="dot" />
      {label}
    </div>
  );
}

export function GlassCard({ children, className = "", glow = false, ...rest }) {
  return (
    <div className={`glass ${glow ? "gborder" : ""} ${className}`} {...rest}>
      {children}
    </div>
  );
}

export function PageHead({ tag, title, sub }) {
  return (
    <header className="page-head">
      {tag && <span className="tag">{tag}</span>}
      <h1>{title}</h1>
      {sub && <p className="muted">{sub}</p>}
    </header>
  );
}

export function Loader({ label = "Processing", steps }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!steps) return;
    const t = setInterval(() => setI((n) => (n + 1) % steps.length), 2200);
    return () => clearInterval(t);
  }, [steps]);
  return (
    <div className="loader" role="status" aria-live="polite">
      <div className="scan-box">
        <div className="scan-line" />
      </div>
      <p>{steps ? steps[i] : label}…</p>
    </div>
  );
}

export function ErrorBox({ message }) {
  if (!message) return null;
  return (
    <div className="error-box" role="alert">
      <strong>Something went wrong</strong>
      <span>{message}</span>
    </div>
  );
}

function prepareImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const max = 1600;
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      const dataUrl = c.toDataURL("image/jpeg", 0.85);
      URL.revokeObjectURL(url);
      resolve({ mimeType: "image/jpeg", data: dataUrl.split(",")[1], preview: dataUrl });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That file could not be read as an image."));
    };
    img.src = url;
  });
}

export function UploadZone({ image, onImage, onError }) {
  const inputRef = useRef(null);
  const [drag, setDrag] = useState(false);
  const handle = async (file) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return onError("Please choose an image file (JPG, PNG or WebP).");
    try {
      onError("");
      onImage(await prepareImage(file));
    } catch (e) {
      onError(e.message);
    }
  };
  return (
    <div
      className={`upload ${drag ? "drag" : ""} ${image ? "has" : ""}`}
      role="button"
      tabIndex={0}
      onClick={() => inputRef.current?.click()}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        handle(e.dataTransfer.files?.[0]);
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          handle(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {image ? (
        <>
          <img src={image.preview} alt="Selected upload preview" />
          <button
            type="button"
            className="btn ghost small"
            onClick={(e) => {
              e.stopPropagation();
              onImage(null);
            }}
          >
            Remove image
          </button>
        </>
      ) : (
        <>
          <div className="upload-icon">⇪</div>
          <strong>Drop an image here</strong>
          <span>or click to browse · JPG, PNG, WebP</span>
        </>
      )}
    </div>
  );
}

const arr = (v) => (Array.isArray(v) ? v : []);
const item = (x) => (typeof x === "string" ? { title: x } : x || {});

function toMarkdown(result, engine, meta) {
  const L = [];
  L.push(`# ${result.title || engine.name + " report"}`);
  L.push(`Engine: ${engine.name}  \nAnalysis ID: ${meta.id}  \nDate: ${new Date(meta.date).toLocaleString()}`);
  L.push(`> AI-generated analysis. Concepts and estimates are not measured or verified data.`);
  if (result.summary) L.push(`## Summary\n${result.summary}`);
  if (arr(result.problems).length) L.push(`## Identified problems\n${arr(result.problems).map((p) => `- ${typeof p === "string" ? p : JSON.stringify(p)}`).join("\n")}`);
  if (arr(result.recommendations).length)
    L.push(`## Recommendations\n${arr(result.recommendations).map(item).map((r) => `- **${r.title || ""}**${r.priority ? ` (${r.priority})` : ""}: ${r.detail || ""}`).join("\n")}`);
  if (arr(result.solutions).length)
    L.push(`## Suggested solutions\n${arr(result.solutions).map(item).map((s) => `- **${s.title || ""}**: ${s.detail || ""}`).join("\n")}`);
  if (result.impact) L.push(`## Environmental impact\n${result.impact}`);
  if (arr(result.findings).length)
    L.push(`## Structured findings\n${arr(result.findings).map(item).map((f) => `- ${f.label || f.title || ""}: ${f.value || f.detail || ""}`).join("\n")}`);
  if (arr(result.flow).length) L.push(`## Pathway\n${arr(result.flow).join(" → ")}`);
  if (result.disclaimer) L.push(`---\n${result.disclaimer}`);
  return L.join("\n\n");
}

export function Report({ result, engine, meta }) {
  const recs = arr(result.recommendations).map(item);
  const sols = arr(result.solutions).map(item);
  const finds = arr(result.findings).map(item);
  const flow = arr(result.flow);
  const download = () => {
    const blob = new Blob([toMarkdown(result, engine, meta)], { type: "text/markdown" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `nexus-${engine.id}-${meta.id.slice(0, 8)}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 500);
  };
  return (
    <article className="report glass gborder">
      <header className="report-head">
        <div>
          <span className="tag">{engine.name}</span>
          <h2>{result.title || `${engine.name} report`}</h2>
          <p className="muted">
            Analysis ID {meta.id.slice(0, 8).toUpperCase()} · {new Date(meta.date).toLocaleString()}
          </p>
        </div>
        <div className="actions no-print">
          <button className="btn" onClick={() => window.print()}>Print / Save PDF</button>
          <button className="btn ghost" onClick={download}>Download</button>
        </div>
      </header>

      <div className="notice">AI-generated analysis from Gemini. Concepts and estimates are not measured or verified data.</div>

      {result.summary && <section><h3>Analysis summary</h3><p>{result.summary}</p></section>}

      {arr(result.problems).length > 0 && (
        <section>
          <h3>Identified problems</h3>
          <ul>{arr(result.problems).map((p, i) => <li key={i}>{typeof p === "string" ? p : JSON.stringify(p)}</li>)}</ul>
        </section>
      )}

      {recs.length > 0 && (
        <section>
          <h3>Recommendations</h3>
          <div className="cards">
            {recs.map((r, i) => (
              <div className="mini" key={i}>
                <div className="mini-top">
                  <strong>{r.title}</strong>
                  {r.priority && <span className={`prio ${r.priority}`}>{r.priority}</span>}
                </div>
                <p>{r.detail}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {sols.length > 0 && (
        <section>
          <h3>Suggested solutions</h3>
          <div className="cards">
            {sols.map((s, i) => (
              <div className="mini" key={i}>
                <strong>{s.title}</strong>
                <p>{s.detail}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {flow.length > 0 && (
        <section>
          <h3>Pathway diagram</h3>
          <div className="flow">
            {flow.map((s, i) => (
              <div className="flow-step" key={i}>
                <span className="flow-n">{i + 1}</span>
                <span>{typeof s === "string" ? s : JSON.stringify(s)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {result.impact && <section><h3>Environmental impact considerations</h3><p>{result.impact}</p></section>}

      {finds.length > 0 && (
        <section>
          <h3>Structured findings</h3>
          <dl className="findings">
            {finds.map((f, i) => (
              <div key={i}>
                <dt>{f.label || f.title}</dt>
                <dd>{f.value || f.detail}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {result.disclaimer && <p className="muted small-text">{result.disclaimer}</p>}
    </article>
  );
}