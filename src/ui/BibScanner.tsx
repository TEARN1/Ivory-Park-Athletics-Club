import { useEffect, useRef, useState } from "react";

/** Text on the printed bib sheets (Club tools → Print bib sheets). */
export const BIB_PREFIX = "IPAC-BIB:";
export function parseBibCode(raw: string): string | null {
  const t = raw.trim();
  if (t.startsWith(BIB_PREFIX)) { const b = t.slice(BIB_PREFIX.length).trim(); return /^[0-9A-Za-z]{1,6}$/.test(b) ? b : null; }
  return /^[0-9]{1,6}$/.test(t) ? t : null; // a plain number works too
}

/**
 * Camera scanner for bib QR codes. Uses the browser's own barcode detector (Chrome on Android);
 * the camera picture is never saved or sent anywhere. Where scanning is not supported the coach types the bib.
 */
export default function BibScanner({ onBib }: { onBib: (bib: string) => string | void }) {
  const [open, setOpen] = useState(false), [msg, setMsg] = useState(""), [typed, setTyped] = useState("");
  const video = useRef<HTMLVideoElement | null>(null);
  const supported = typeof window !== "undefined" && "BarcodeDetector" in window && !!navigator.mediaDevices?.getUserMedia;

  useEffect(() => {
    if (!open || !supported) return;
    let stream: MediaStream | null = null, stop = false, last = "", lastAt = 0;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (!video.current) return;
        video.current.srcObject = stream; await video.current.play();
        const det = new (window as any).BarcodeDetector({ formats: ["qr_code"] });
        const loop = async () => {
          if (stop || !video.current) return;
          try {
            const codes = await det.detect(video.current);
            for (const c of codes) {
              const bib = parseBibCode(String(c.rawValue ?? ""));
              if (bib && (bib !== last || Date.now() - lastAt > 3000)) { last = bib; lastAt = Date.now(); navigator.vibrate?.(60); setMsg(onBib(bib) || `Bib ${bib} checked in`); }
            }
          } catch { /* frame not ready */ }
          setTimeout(loop, 250);
        };
        loop();
      } catch { setMsg("Could not open the camera. Type the bib instead."); }
    })();
    return () => { stop = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = () => { const b = parseBibCode(typed); if (!b) { setMsg("Type a bib number"); return; } setMsg(onBib(b) || `Bib ${b} checked in`); setTyped(""); };
  return (
    <section className="ipac-card">
      <h2>Check in by bib</h2>
      {supported ? (
        <button className="ipac-btn ipac-btn-outline" onClick={() => { setOpen(!open); setMsg(""); }}>{open ? "Stop scanning" : "Scan bib QR codes"}</button>
      ) : <p className="ipac-hint">This browser cannot scan QR codes. Type the bib number.</p>}
      {open && supported && <video ref={video} muted playsInline aria-label="Camera for bib scanning" style={{ width: "100%", maxWidth: 360, borderRadius: 12, marginTop: 8, background: "#000" }} />}
      <div className="ipac-form" style={{ marginTop: 8 }}>
        <input aria-label="Bib number to check in" inputMode="numeric" placeholder="Bib number" value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
        <button className="ipac-btn ipac-btn-primary" onClick={submit}>Check in</button>
      </div>
      {msg && <p role="status" className="ipac-hint">{msg}</p>}
    </section>
  );
}
