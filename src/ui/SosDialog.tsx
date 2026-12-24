import { useEffect, useRef, useState } from "react";
import { startAlarmLoop, vibrate } from "../lib/sound";

/** Emergency SOS: shows the phone's GPS position, WhatsApp/SMS links and a loud siren. */
export default function SosDialog({ onClose }: { onClose: () => void }) {
  const showSos = true, setShowSos = (v: boolean) => { if (!v) onClose(); };
  const [sosLocation, setSosLocation] = useState<{ lat: number; lon: number; accuracy: number } | null>(null);
  const [sosSiren, setSosSiren] = useState(false);
  const sosSirenStop = useRef<(() => void) | null>(null);
  useEffect(() => () => { sosSirenStop.current?.(); }, []); // stop the siren when the dialog closes
  // Emergency SOS GPS tracking
  useEffect(() => {
    if (!showSos) {
      if (sosSirenStop.current) {
        sosSirenStop.current();
        sosSirenStop.current = null;
        setSosSiren(false);
      }
      return;
    }
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setSosLocation({
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
            accuracy: Math.round(pos.coords.accuracy),
          });
        },
        () => {},
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
      );
    }
  }, [showSos]);
  return (
        <div className="ipac-scrim" onClick={(e) => e.target === e.currentTarget && setShowSos(false)}>
          <div className="ipac-sheet ipac-sos-sheet" role="dialog" aria-modal="true" aria-label="Emergency SOS Beacon">
            <div className="ipac-sheet-head">
              <h2 style={{ color: "#ff4a52" }}>Emergency SOS Beacon</h2>
              <button className="ipac-btn-icon-close" autoFocus aria-label="Close SOS" onClick={() => setShowSos(false)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
            <p className="ipac-hint" style={{ marginTop: 0 }}>
              Broadcast your high-accuracy GPS coordinates to the coach and emergency contacts in case of road injury, stray dog pack, or distress.
            </p>
            <div className="ipac-sos-coords-card">
              <span className="ipac-sos-coords-label">High-Accuracy GPS Lock</span>
              <div className="ipac-sos-coords-val">
                {sosLocation ? `${sosLocation.lat.toFixed(5)}, ${sosLocation.lon.toFixed(5)}` : "Acquiring satellite lock…"}
              </div>
              <small style={{ color: "#94a3b8" }}>
                {sosLocation ? `Accuracy within +/- ${sosLocation.accuracy} meters` : "Enabling GPS sensors…"}
              </small>
            </div>
  
            <div style={{ display: "grid", gap: "10px", marginTop: "16px" }}>
              <a
                className="ipac-btn ipac-btn-hero ipac-btn-wide"
                style={{ background: "#25D366", borderColor: "#25D366", color: "#000000", fontWeight: 800, textDecoration: "none", textAlign: "center", display: "flex", alignItems: "center", justifyContent: "center" }}
                href={`https://wa.me/?text=${encodeURIComponent(`EMERGENCY SOS: Ivory Park athlete requires immediate assistance on training route. Location coordinates: https://maps.google.com/?q=${sosLocation?.lat || -25.9967},${sosLocation?.lon || 28.2}`)}`}
                target="_blank"
                rel="noreferrer"
              >
                Send SOS via WhatsApp
              </a>
              <a
                className="ipac-btn ipac-btn-outline ipac-btn-wide"
                style={{ textDecoration: "none", textAlign: "center", display: "flex", alignItems: "center", justifyContent: "center" }}
                href={`sms:?body=${encodeURIComponent(`EMERGENCY SOS: Ivory Park athlete requires immediate assistance. Coordinates: https://maps.google.com/?q=${sosLocation?.lat || -25.9967},${sosLocation?.lon || 28.2}`)}`}
              >
                Send SOS via SMS (Zero Data)
              </a>
              <button
                type="button"
                className="ipac-btn ipac-btn-quiet"
                style={{ color: sosSiren ? "#ff8088" : "inherit" }}
                onClick={() => {
                  if (sosSiren) {
                    if (sosSirenStop.current) {
                      sosSirenStop.current();
                      sosSirenStop.current = null;
                    }
                    setSosSiren(false);
                  } else {
                    sosSirenStop.current = startAlarmLoop("siren");
                    vibrate([400, 200, 400, 200, 800]);
                    setSosSiren(true);
                  }
                }}
              >
                {sosSiren ? "Stop Loud Siren Alarm" : "Play Loud Distress Siren"}
              </button>
            </div>
          </div>
        </div>
  );
}
