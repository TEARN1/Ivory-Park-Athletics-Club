import { useEffect, useState } from "react";

type Battery = { level: number; charging: boolean; addEventListener: (e: string, f: () => void) => void; removeEventListener: (e: string, f: () => void) => void };

/** Warns the timekeeper when the phone may die mid-session. Silent on phones that don't report battery. */
export default function BatteryWarning() {
  const [b, setB] = useState<{ level: number; charging: boolean } | null>(null);
  useEffect(() => {
    let bat: Battery | undefined; const update = () => bat && setB({ level: bat.level, charging: bat.charging });
    (navigator as unknown as { getBattery?: () => Promise<Battery> }).getBattery?.().then((x) => { bat = x; update(); x.addEventListener("levelchange", update); x.addEventListener("chargingchange", update); }).catch(() => {});
    return () => { bat?.removeEventListener("levelchange", update); bat?.removeEventListener("chargingchange", update); };
  }, []);
  if (!b || b.charging || b.level >= 0.3) return null;
  return <p className="ipac-err" role="alert">Battery at {Math.round(b.level * 100)}%. Plug in a power bank, or have a second phone ready to keep timing. Times are saved on this phone as you go.</p>;
}
