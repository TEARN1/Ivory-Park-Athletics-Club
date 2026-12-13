import { useEffect, useRef, useState } from "react";
import type { TrackPoint } from "../lib/geo";
import { loadGpsTests, phoneName, saveGpsTest, scoreGpsTest, verdictText, type GpsTestResult } from "../lib/gpsTest";

/** Walk a distance you know and see how accurate this phone's GPS is. */
export default function GpsTest() {
  const [knownM, setKnownM] = useState(400);
  const [running, setRunning] = useState(false);
  const [pts, setPts] = useState<TrackPoint[]>([]);
  const [err, setErr] = useState("");
  const [results, setResults] = useState<GpsTestResult[]>(loadGpsTests);
  const watch = useRef<number | null>(null), t0 = useRef(0);

  const stopWatch = () => { if (watch.current !== null) navigator.geolocation.clearWatch(watch.current); watch.current = null; };
  useEffect(() => stopWatch, []);

  const start = () => {
    if (!navigator.geolocation) { setErr("This phone or browser has no GPS."); return; }
    setErr(""); setPts([]); t0.current = Date.now(); setRunning(true);
    watch.current = navigator.geolocation.watchPosition(
      (p) => setPts((x) => [...x, { lat: p.coords.latitude, lon: p.coords.longitude, t: Date.now() - t0.current, acc: p.coords.accuracy }]),
      (e) => { setErr(e.code === 1 ? "Location permission refused. Allow location for this site in the phone settings." : "Could not read GPS. Go outside, away from tall buildings."); stopWatch(); setRunning(false); },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    );
  };
  const finish = () => {
    stopWatch(); setRunning(false);
    const r = scoreGpsTest(pts, knownM, phoneName(navigator.userAgent));
    saveGpsTest(r); setResults(loadGpsTests());
  };

  return (
    <section className="ipac-card" aria-label="GPS accuracy test">
      <h2>GPS accuracy test</h2>
      <p className="ipac-hint">Cheap phones can be wrong by a lot. Walk or jog a distance you know, like one lap of a 400 m track, holding the phone as runners will. Do it once on every phone the club uses.</p>
      <div className="ipac-seg" role="group" aria-label="Known distance">
        {[400, 1000, 5000].map((m) => <button key={m} aria-pressed={knownM === m} disabled={running} onClick={() => setKnownM(m)}>{m >= 1000 ? `${m / 1000} km` : `${m} m`}</button>)}
      </div>
      {!running
        ? <button className="ipac-btn ipac-btn-primary ipac-btn-wide" style={{ marginTop: 10 }} onClick={start}>Start at the start line</button>
        : <>
            <p role="status" style={{ margin: "10px 0" }}>Recording… {pts.length} GPS points{pts.length ? `, phone says ±${Math.round(pts[pts.length - 1].acc ?? 0)} m` : ""}. Press Finish exactly at the end.</p>
            <button className="ipac-btn ipac-btn-hero ipac-btn-wide" onClick={finish}>Finish</button>
          </>}
      {err && <p role="alert" className="ipac-err">{err}</p>}
      {results.length > 0 && (
        <ul style={{ listStyle: "none", padding: 0, marginTop: 12, display: "grid", gap: 8 }}>
          {results.slice(0, 5).map((r) => (
            <li key={r.at} style={{ borderLeft: `4px solid ${r.verdict === "good" ? "#059669" : r.verdict === "ok" ? "#d97706" : "#dc2626"}`, padding: "4px 10px" }}>
              <b>{r.phone}</b>: measured {r.measuredM} m of {r.knownM} m ({r.errorPct}% off{r.avgAccM ? `, ±${r.avgAccM} m` : ""})
              <div className="ipac-hint" style={{ margin: 0 }}>{verdictText(r)} · {new Date(r.at).toLocaleDateString()}</div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
