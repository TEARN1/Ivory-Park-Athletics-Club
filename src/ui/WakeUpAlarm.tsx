import type { CoachAlarm } from "../lib/alarms";

/** Full-screen morning wake-up alarm. */
export default function WakeUpAlarm({ activeAlarm, dismissWakeUp, snoozeWakeUp }: { activeAlarm: CoachAlarm; dismissWakeUp: () => void; snoozeWakeUp: () => void }) {
  return (
        <div className="ipac-alarm-firing-scrim" role="dialog" aria-modal="true" aria-label="Morning wake-up alarm">
          <div className="ipac-alarm-firing-card">
            <div style={{ textTransform: "uppercase", letterSpacing: "2px", fontSize: "0.85rem", color: "#ff8088", fontWeight: 800 }}>
              Ivory Park Athletics Club - Morning Wake-Up
            </div>
            <div className="ipac-alarm-time-huge">{activeAlarm.time}</div>
            <h2 style={{ margin: "4px 0 10px", fontSize: "1.4rem", color: "#ffffff" }}>
              {activeAlarm.programTitle}
            </h2>
            <div style={{ background: "rgba(255, 255, 255, 0.08)", padding: "12px", borderRadius: "10px", marginBottom: "16px", textAlign: "left", fontSize: "0.9rem" }}>
              <p style={{ margin: "0 0 6px" }}><b>Meetup Point:</b> {activeAlarm.meetupPoint}</p>
              {activeAlarm.departureTime && <p style={{ margin: "0 0 6px" }}><b>Transport Departs:</b> {activeAlarm.departureTime}</p>}
              {activeAlarm.instructions && <p style={{ margin: 0, color: "#cbd5e1" }}><b>Coach Note:</b> {activeAlarm.instructions}</p>}
            </div>
            <div style={{ display: "grid", gap: "10px" }}>
              <button
                type="button"
                className="ipac-btn ipac-btn-hero ipac-btn-wide"
                style={{ minHeight: "52px", fontSize: "1.1rem", fontWeight: 800 }}
                onClick={dismissWakeUp}
              >
                I Am Awake / Confirm Check-In
              </button>
              <button
                type="button"
                className="ipac-btn ipac-btn-outline"
                style={{ minHeight: "42px", color: "#ffffff", borderColor: "rgba(255, 255, 255, 0.4)" }}
                onClick={snoozeWakeUp}
              >
                Snooze 5 Minutes
              </button>
            </div>
          </div>
        </div>
  );
}
