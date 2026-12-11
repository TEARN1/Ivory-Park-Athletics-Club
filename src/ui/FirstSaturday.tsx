import { useState } from "react";

/** Step-by-step list so a new coach can run a first timed session without help. Ticks are kept on this phone. */
export const FIRST_SATURDAY: { when: string; steps: string[] }[] = [
  { when: "The night before", steps: [
    "Charge the timing phone fully. Bring a power bank.",
    "Runners tab: add every runner with a bib number (under-18s need a parent's consent recorded).",
    "Club tab → Club tools → Print bib sheets. Pin a bib on each runner.",
    "Turn the phone's sound up and do a test: Session → add yourself → Start → tap your tile.",
  ] },
  { when: "At the start line", steps: [
    "Pick Race and the distance.",
    "Check runners in: scan or type each bib (Check in by bib), or tap Check in club runners.",
    "Count heads. The number next to Who is running must match the runners in front of you.",
    "Press Start. The countdown and Go are spoken out loud.",
  ] },
  { when: "At the finish", steps: [
    "Tap each runner's tile, or type their bib, the moment they cross the line.",
    "Tapped the wrong one? Press Undo on the message at the bottom.",
    "A time is wrong? Press Fix next to it.",
    "When everyone is home, press See results.",
  ] },
  { when: "After", steps: [
    "Share results image (first names and initials only) or Copy results as SMS text.",
    "Club tab → Club tools → Export everything, once a week, as a backup.",
  ] },
];

const KEY = "ipac-first-saturday";

export default function FirstSaturday() {
  const [done, setDone] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { return []; } });
  const toggle = (id: string) => { const n = done.includes(id) ? done.filter((x) => x !== id) : [...done, id]; setDone(n); try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* ignore */ } };
  const total = FIRST_SATURDAY.reduce((a, g) => a + g.steps.length, 0);
  return (
    <details className="ipac-card ipac-more">
      <summary style={{ cursor: "pointer", fontWeight: 700 }}>First time timing? Checklist ({done.length} of {total} done)</summary>
      {FIRST_SATURDAY.map((g, gi) => (
        <div key={g.when}>
          <h3 style={{ marginTop: 12 }}>{g.when}</h3>
          {g.steps.map((step, si) => { const id = `${gi}.${si}`; return (
            <label key={id} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "6px 0", minHeight: 44 }}>
              <input type="checkbox" checked={done.includes(id)} onChange={() => toggle(id)} style={{ width: 22, height: 22, flex: "none" }} />
              <span style={{ textDecoration: done.includes(id) ? "line-through" : undefined }}>{step}</span>
            </label>); })}
        </div>
      ))}
      {done.length > 0 && <button className="ipac-btn ipac-btn-quiet" onClick={() => { setDone([]); try { localStorage.removeItem(KEY); } catch { /* ignore */ } }}>Clear ticks</button>}
    </details>
  );
}
