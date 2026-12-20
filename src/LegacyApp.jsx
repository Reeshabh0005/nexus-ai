import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { Leaf, Recycle, Network, Wind, Sprout, Globe2, Upload, Sparkles, ArrowRight, CheckCircle2, AlertTriangle, Menu, X } from "lucide-react";
import "./style.css";

const API = "http://localhost:3001";
const modules = [
  { id:"nature", name:"Nature Code", tag:"Biomimicry intelligence", icon:Leaf, desc:"Turn a nature photograph into nature-inspired design principles." },
  { id:"material", name:"Material Time Machine", tag:"Circular material pathways", icon:Recycle, desc:"Explore repair, reuse and recovery options for an everyday object." },
  { id:"resource", name:"Resource Twin", tag:"Community resource matching", icon:Network, desc:"Match sample surplus listings with sample requests." },
  { id:"climate", name:"Thermal Earth", tag:"Passive climate concepts", icon:Wind, desc:"Explore shade, ventilation and passive-comfort ideas." },
  { id:"ecosystem", name:"Ecosystem Rebirth", tag:"Regenerative site concepts", icon:Sprout, desc:"Draft a small-site restoration concept with local verification flags." }
];

const seedListings = [
  { id:1, kind:"Surplus", item:"Clean cardboard sheets", quantity:"40 sheets", from:"Patna Community Print Hub", details:"Dry, flattened, sample listing" },
  { id:2, kind:"Surplus", item:"Wood offcuts", quantity:"12 kg", from:"Sample Furniture Workshop", details:"Untreated offcuts; inspect before use" },
  { id:3, kind:"Surplus", item:"Reusable glass jars", quantity:"30 jars", from:"Sample Neighbourhood Café", details:"Washed; lids included" },
  { id:4, kind:"Request", item:"Cardboard for school exhibition", quantity:"25 sheets", from:"Sample School Eco Club", details:"Clean sheets preferred" },
  { id:5, kind:"Request", item:"Small wood pieces for craft", quantity:"5 kg", from:"Sample Youth Maker Group", details:"No painted or treated wood" },
  { id:6, kind:"Request", item:"Jars for seed storage", quantity:"20 jars", from:"Sample Community Garden", details:"Clean jars with lids" }
];

function App() {
  const [active, setActive] = useState("overview");
  const [status, setStatus] = useState({ mode:"checking…" });
  const [outputs, setOutputs] = useState({});
  const [busy, setBusy] = useState({});
  const [natureFile, setNatureFile] = useState(null);
  const [objectFile, setObjectFile] = useState(null);
  const [natureContext, setNatureContext] = useState("Explore how the visible natural structure could inspire a low-impact product or building.");
  const [objectContext, setObjectContext] = useState("Suggest realistic repair, reuse and recycling pathways.");
  const [surplus, setSurplus] = useState({ item:"Clean cardboard sheets", quantity:"40 sheets", from:"Sample Print Hub" });
  const [request, setRequest] = useState({ item:"Cardboard for school exhibition", quantity:"25 sheets", from:"Sample School Eco Club" });
  const [site, setSite] = useState({ location:"Patna, Bihar (sample location)", area:"120", surface:"Mostly paved courtyard", sun:"Strong afternoon sun", issue:"The courtyard gets hot in summer and has little shade." });
  const [eco, setEco] = useState("A small unused paved corner beside a school boundary wall in Patna. It receives morning sun, has compacted soil in a nearby strip, and rainwater currently runs off quickly.");
  const [integrated, setIntegrated] = useState("");

  useEffect(() => { fetch(`${API}/api/status`).then(r=>r.json()).then(setStatus).catch(()=>setStatus({mode:"server not running"})); }, []);

  const matches = useMemo(() => {
    const words = s => s.toLowerCase().split(/[^a-z0-9]+/).filter(w=>w.length>3);
    const a = words(surplus.item), b = words(request.item);
    const overlap = a.filter(w=>b.includes(w));
    const score = Math.round((overlap.length / Math.max(1, new Set([...a,...b]).size))*100);
    return { score, overlap, compatible: overlap.length > 0 };
  }, [surplus.item, request.item]);

  async function filePayload(file) {
    if (!file) return null;
    const data = await new Promise((resolve,reject) => {
      const reader = new FileReader(); reader.onload=()=>resolve(reader.result.split(",")[1]); reader.onerror=reject; reader.readAsDataURL(file);
    });
    return { data, mimeType:file.type || "image/jpeg" };
  }
  async function analyze(type, text, file) {
    setBusy(p=>({...p,[type]:true}));
    try {
      const image = file ? await filePayload(file) : undefined;
      const response = await fetch(`${API}/api/analyze`, { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({type,text,image}) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Request failed");
      setOutputs(p=>({...p,[type]:data.result}));
    } catch(e) { setOutputs(p=>({...p,[type]:`Error: ${e.message}. Is the backend running?`})); }
    finally { setBusy(p=>({...p,[type]:false})); }
  }
  async function buildIntegrated() {
    setBusy(p=>({...p,integrated:true}));
    const scenario = `
SAMPLE LOCATION: ${site.location}
SITE AREA: ${site.area} square metres (user-entered sample)
SITE SURFACE: ${site.surface}
SUN EXPOSURE: ${site.sun}
SITE ISSUE: ${site.issue}
ECOSYSTEM SITE DESCRIPTION: ${eco}
RESOURCE TWIN SAMPLE SURPLUS: ${JSON.stringify(surplus)}
RESOURCE TWIN SAMPLE REQUEST: ${JSON.stringify(request)}
RESOURCE MATCH RESULT: ${matches.compatible ? "Potential text match" : "No strong text match"}; overlap terms: ${matches.overlap.join(", ") || "none"}. This is a simple keyword demo, not a verified logistics match.
NATURE CODE OUTPUT: ${outputs.nature || "Not run"}
MATERIAL TIME MACHINE OUTPUT: ${outputs.material || "Not run"}
THERMAL EARTH OUTPUT: ${outputs.climate || "Not run"}
ECOSYSTEM REBIRTH OUTPUT: ${outputs.ecosystem || "Not run"}
RESOURCE TWIN: sample listing and request shown above.
IMPORTANT: All listings and site details are sample/user-entered data. Do not imply sensors, live databases, or external verification.
`;
    try {
      const r=await fetch(`${API}/api/integrate`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({scenario})});
      const d=await r.json(); if(!r.ok) throw new Error(d.error || "Request failed"); setIntegrated(d.result);
    } catch(e) { setIntegrated(`Error: ${e.message}. Is the backend running?`); }
    finally { setBusy(p=>({...p,integrated:false})); }
  }

  const nav = [{id:"overview",name:"Overview",icon:Globe2},...modules.map(m=>({id:m.id,name:m.name,icon:m.icon})),{id:"nexus",name:"NEXUS World",icon:Sparkles}];
  const current = modules.find(m=>m.id===active);
  return <div className="app-shell">
    <aside className={`sidebar ${active==="menu"?"mobile-open":""}`}>
      <div className="brand"><div className="brand-mark"><Leaf size={22}/></div><div><b>NEXUS AI</b><small>REGENERATIVE INTELLIGENCE</small></div></div>
      <div className="side-label">WORKSPACE</div>
      {nav.map(item=><button key={item.id} className={`nav-item ${active===item.id?"selected":""}`} onClick={()=>setActive(item.id)}><item.icon size={18}/><span>{item.name}</span>{item.id==="nexus"&&<span className="nav-dot"/>}</button>)}
      <div className="sidebar-bottom"><div className="status-dot"/><div><b>Prototype environment</b><small>{status.mode || "checking connection"}</small></div></div>
    </aside>
    <main className="main">
      <header className="topbar"><button className="mobile-menu" onClick={()=>setActive(active==="menu"?"overview":"menu")}><Menu/></button><div className="crumb">Workspace <span>/</span> {current?.name || (active==="nexus"?"NEXUS World":"Overview")}</div><div className="top-right"><span className="sample-pill">SAMPLE DATA</span><span className="avatar">N</span></div></header>
      <div className="content">
        {active==="overview" && <Overview onGo={setActive} />}
        {active==="nature" && <ModulePage title="Nature Code" eyebrow="01 / BIOMIMICRY INTELLIGENCE" desc="Upload a nature image. Gemini will explain visible structures and translate a natural principle into design inspiration." file={natureFile} setFile={setNatureFile} context={natureContext} setContext={setNatureContext} onRun={()=>analyze("nature",natureContext,natureFile)} result={outputs.nature} busy={busy.nature} accept="image/*" />}
        {active==="material" && <ModulePage title="Material Time Machine" eyebrow="02 / CIRCULAR MATERIAL PATHWAYS" desc="Upload an object image to explore ways to keep its value in use through repair, reuse or material recovery." file={objectFile} setFile={setObjectFile} context={objectContext} setContext={setObjectContext} onRun={()=>analyze("material",objectContext,objectFile)} result={outputs.material} busy={busy.material} accept="image/*" />}
        {active==="resource" && <ResourcePage surplus={surplus} setSurplus={setSurplus} request={request} setRequest={setRequest} matches={matches}/>}
        {active==="climate" && <ClimatePage site={site} setSite={setSite} onRun={()=>analyze("climate",JSON.stringify(site))} result={outputs.climate} busy={busy.climate}/>}
        {active==="ecosystem" && <EcoPage eco={eco} setEco={setEco} onRun={()=>analyze("ecosystem",eco)} result={outputs.ecosystem} busy={busy.ecosystem}/>}
        {active==="nexus" && <section><PageHead eyebrow="NEXUS WORLD / INTEGRATION" title="One place. One connected proposal." desc="Combine the five engines into a single regenerative concept. Run the individual modules first for a richer report; missing outputs will be marked as not run."/><div className="integration-grid"><div className="panel"><h3>Scenario snapshot</h3><p><b>Location:</b> {site.location}</p><p><b>Site:</b> {site.area} m² · {site.surface}</p><p><b>Challenge:</b> {site.issue}</p><p><b>Resource match:</b> {matches.compatible?"Potential keyword match":"No strong keyword match"}</p><div className="module-checks">{modules.filter(m=>m.id!=="resource").map(m=><div key={m.id}><span className={outputs[m.id]?"check-on":"check-off"}>{outputs[m.id]?"✓":"–"}</span>{m.name}</div>)}</div><button className="primary" onClick={buildIntegrated} disabled={busy.integrated}>{busy.integrated?"Building proposal…":"Generate integrated proposal"} <ArrowRight size={17}/></button></div><div className="panel soft"><div className="mini-kicker">INTEGRATION LOGIC</div><h3>From five insights to one plan</h3><p>Nature-inspired design + material pathways + resource matching + passive climate + ecological restoration.</p><div className="flow-line"><span>INSIGHT</span><ArrowRight/><span>COORDINATION</span><ArrowRight/><span>ACTION PLAN</span></div><p className="muted tiny">No live sensor feeds or city-wide database are connected in this prototype.</p></div></div>{integrated&&<Result title="NEXUS WORLD proposal" result={integrated}/>}</section>}
      </div>
    </main>
  </div>;
}

function Overview({onGo}) {
  return <><section className="hero"><div className="hero-copy"><div className="eyebrow"><span/> INTELLIGENCE FOR A REGENERATIVE WORLD</div><h1>Discover what the world<br/><em>could become.</em></h1><p>Five experimental AI engines. One connected vision for a world that restores more than it consumes.</p><button className="primary" onClick={()=>onGo("nature")}>Explore the engines <ArrowRight size={17}/></button><div className="hero-note"><CheckCircle2 size={15}/> Working prototype · sample data clearly labelled</div></div><div className="hero-art"><div className="orb"><div className="orb-core"><Leaf size={62}/></div><span className="orbit orbit-a"/><span className="orbit orbit-b"/><span className="orbit-dot dot-a"/><span className="orbit-dot dot-b"/><span className="orbit-dot dot-c"/></div><div className="art-caption">NATURE × TECHNOLOGY × POSSIBILITY</div></div></section>
    <div className="section-heading"><div><div className="eyebrow">THE FIVE ENGINES</div><h2>Explore the intelligence layer</h2></div><span className="muted">01 — 05</span></div>
    <div className="module-grid">{modules.map((m,i)=><button className="module-card" key={m.id} onClick={()=>onGo(m.id)}><div className="card-top"><div className="module-icon"><m.icon size={21}/></div><span>0{i+1}</span></div><h3>{m.name}</h3><small>{m.tag}</small><p>{m.desc}</p><div className="card-link">Open engine <ArrowRight size={15}/></div></button>)}</div>
    <div className="notice"><AlertTriangle size={18}/><div><b>Prototype transparency</b><p>Resource listings are seeded sample records. Site conditions are user-entered. AI suggestions are concepts, not engineering, recycling or ecological certification.</p></div></div>
  </>;
}

function PageHead({eyebrow,title,desc}) { return <div className="page-head"><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{desc}</p></div>; }
function UploadBox({file,setFile,accept}) {
  return <label className="upload-box"><input type="file" accept={accept} onChange={e=>setFile(e.target.files?.[0]||null)}/>{file?<><div className="file-chip"><CheckCircle2/>{file.name}</div><small>Click to choose a different image</small></>:<><div className="upload-icon"><Upload/></div><b>Drop an image here or browse</b><small>PNG, JPG or WEBP · keep uploads under 8 MB</small></>}</label>;
}
function ModulePage({title,eyebrow,desc,file,setFile,context,setContext,onRun,result,busy,accept}) {
  return <section><PageHead eyebrow={eyebrow} title={title} desc={desc}/><div className="work-grid"><div className="panel"><h3>Input image</h3><UploadBox file={file} setFile={setFile} accept={accept}/><label className="field-label">What should the AI focus on?</label><textarea value={context} onChange={e=>setContext(e.target.value)} rows="4"/><button className="primary full" onClick={onRun} disabled={!file||busy}>{busy?"Analysing image…":"Analyse with Gemini"} <Sparkles size={17}/></button></div><div className="panel result-panel"><div className="result-top"><div><div className="mini-kicker">AI EXPLORATION</div><h3>Analysis output</h3></div><span className="live-tag">CONCEPT ONLY</span></div>{result?<Result result={result}/>:<div className="empty-state"><div className="empty-symbol"><Sparkles size={25}/></div><b>Your analysis will appear here</b><p>Upload an image and run the engine to generate a structured explanation.</p></div>}</div></div></section>;
}
function Result({title="Generated insight",result}) { return <div className="result"><h3>{title}</h3><pre>{result}</pre></div>; }
function ResourcePage({surplus,setSurplus,request,setRequest,matches}) {
  return <section><PageHead eyebrow="03 / COMMUNITY RESOURCE INTELLIGENCE" title="Waste is a connection waiting to happen." desc="Add a sample surplus listing and a sample request. Resource Twin uses a transparent keyword demo to show a possible match."/><div className="two-panels"><ListingForm title="Available surplus" data={surplus} setData={setSurplus} kind="Surplus"/><ListingForm title="Resource request" data={request} setData={setRequest} kind="Request"/></div><div className="panel match-panel"><div className="match-head"><div><div className="mini-kicker">MATCHING SCREEN</div><h3>Potential resource connection</h3></div><span className="sample-pill">SAMPLE MATCH</span></div><div className="match-result"><div className="match-score">{matches.compatible?matches.score+"%":"—"}</div><div><b>{matches.compatible?"Potential keyword overlap found":"No strong keyword overlap"}</b><p>{matches.compatible?`Shared terms: ${matches.overlap.join(", ")}. Check quantity, condition, distance and safety manually.`:"Try descriptions that refer to the same material or resource."}</p></div></div><div className="match-warning"><AlertTriangle size={16}/> This is a simple text-overlap demonstration, not an AI-verified match, inventory system or logistics service.</div></div></section>;
}
function ListingForm({title,data,setData,kind}) { return <div className="panel"><div className="mini-kicker">{kind.toUpperCase()} / SAMPLE ENTRY</div><h3>{title}</h3><label className="field-label">Item or material</label><input value={data.item} onChange={e=>setData({...data,item:e.target.value})}/><label className="field-label">Quantity</label><input value={data.quantity} onChange={e=>setData({...data,quantity:e.target.value})}/><label className="field-label">Organisation / source</label><input value={data.from} onChange={e=>setData({...data,from:e.target.value})}/></div>; }
function ClimatePage({site,setSite,onRun,result,busy}) {
  const update=(k,v)=>setSite(p=>({...p,[k]:v}));
  return <section><PageHead eyebrow="04 / PASSIVE CLIMATE INTELLIGENCE" title="Design with the climate, not against it." desc="Enter basic site details to generate passive-comfort ideas. The model will state assumptions and information gaps."/><div className="work-grid"><div className="panel"><h3>Site details</h3><label className="field-label">Location</label><input value={site.location} onChange={e=>update("location",e.target.value)}/><label className="field-label">Approximate area (m²)</label><input type="number" value={site.area} onChange={e=>update("area",e.target.value)}/><label className="field-label">Surface / surroundings</label><input value={site.surface} onChange={e=>update("surface",e.target.value)}/><label className="field-label">Sun exposure</label><input value={site.sun} onChange={e=>update("sun",e.target.value)}/><label className="field-label">Main comfort issue</label><textarea rows="3" value={site.issue} onChange={e=>update("issue",e.target.value)}/><button className="primary full" onClick={onRun} disabled={busy}>{busy?"Generating ideas…":"Generate passive-climate ideas"} <ArrowRight size={17}/></button></div><div className="panel result-panel">{result?<Result result={result}/>:<div className="empty-state"><Wind size={30}/><b>Climate concept awaits</b><p>Ideas may include shade, airflow, vegetation and surface choices. No live weather or sensor data is connected.</p></div>}</div></div></section>;
}
function EcoPage({eco,setEco,onRun,result,busy}) {
  return <section><PageHead eyebrow="05 / REGENERATIVE ECOLOGY" title="Give overlooked spaces a living purpose." desc="Describe a small site and generate a restoration concept, including biodiversity, water, soil and maintenance considerations."/><div className="work-grid"><div className="panel"><h3>Site description</h3><label className="field-label">Describe the space</label><textarea rows="9" value={eco} onChange={e=>setEco(e.target.value)}/><button className="primary full" onClick={onRun} disabled={busy}>{busy?"Designing concept…":"Generate restoration concept"} <Sprout size={17}/></button><div className="local-check"><AlertTriangle size={16}/> Plant choices must be checked against local native-species guidance and invasive-species lists.</div></div><div className="panel result-panel">{result?<Result result={result}/>:<div className="empty-state"><Sprout size={30}/><b>Restoration concept awaits</b><p>AI will draft a concept. It is not a species prescription or ecological survey.</p></div>}</div></div></section>;
}

createRoot(document.getElementById("root")).render(<App/>);
