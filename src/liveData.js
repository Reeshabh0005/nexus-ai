const CITIES = [
  ["Dubai", 25.2, 55.3],
  ["Phoenix", 33.4, -112],
  ["Delhi", 28.6, 77.2],
  ["Riyadh", 24.7, 46.7],
  ["Cairo", 30.0, 31.2],
  ["Lagos", 6.5, 3.4],
  ["Jakarta", -6.2, 106.8],
  ["Sao Paulo", -23.5, -46.6],
  ["Giridih", 24.2, 86.3],
];

async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${new URL(url).hostname} returned ${r.status}`);
  return r.json();
}

async function thermal() {
  const lat = CITIES.map((c) => c[1]).join(",");
  const lon = CITIES.map((c) => c[2]).join(",");
  const d = await getJSON(
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m`
  );
  const list = Array.isArray(d) ? d : [d];
  return list.map((x, i) => ({
    name: `thermal-${i}`,
    title: CITIES[i][0],
    lat: CITIES[i][1],
    lon: CITIES[i][2],
    layer: "thermal",
    live: true,
    detail: `Current air temperature: ${x.current.temperature_2m} ${x.current_units.temperature_2m}`,
    source: "Open-Meteo (measured and modelled weather data)",
  }));
}

async function events() {
  const d = await getJSON("https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=60");
  const out = [];
  d.events.forEach((e, i) => {
    const g = e.geometry?.[e.geometry.length - 1];
    if (g?.type !== "Point") return;
    out.push({
      name: `event-${i}`,
      title: e.title,
      lat: g.coordinates[1],
      lon: g.coordinates[0],
      layer: "events",
      live: true,
      detail: `${e.categories?.[0]?.title || "Event"} · last update ${String(g.date).slice(0, 10)}`,
      source: "NASA EONET",
    });
  });
  return out;
}

async function biodiversity() {
  const offset = Math.floor(Math.random() * 50000);
  const d = await getJSON(
    `https://api.gbif.org/v1/occurrence/search?hasCoordinate=true&hasGeospatialIssue=false&limit=40&offset=${offset}`
  );
  return d.results
    .filter((r) => r.decimalLatitude != null && r.decimalLongitude != null)
    .map((r, i) => ({
      name: `bio-${i}`,
      title: r.species || r.scientificName || "Species record",
      lat: r.decimalLatitude,
      lon: r.decimalLongitude,
      layer: "bio",
      live: true,
      detail: `Observed ${String(r.eventDate || "date unknown").slice(0, 10)} · ${r.basisOfRecord || ""}`,
      source: "GBIF occurrence record (random sample, not a survey)",
    }));
}

export async function loadLive() {
  const [t, e, b] = await Promise.allSettled([thermal(), events(), biodiversity()]);
  const sites = [];
  const errors = [];
  for (const r of [t, e, b]) {
    if (r.status === "fulfilled") sites.push(...r.value);
    else errors.push(r.reason?.message || "A data source failed");
  }
  return { sites, errors };
}