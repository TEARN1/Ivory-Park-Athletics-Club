import { qrSvg } from "../lib/join";
import { useEffect, useRef, useState } from "react";
import {
  loadGeminiApiKey,
  processCoachQuery,
  saveGeminiApiKey,
  validateGeminiApiKey,
  type CoachAction,
  type CoachMessage,
  type CoachStructuredReport,
  type KeyValidationResult,
} from "../lib/geminiCoach";
import {
  loadClubAiConfig,
  saveClubAiConfig,
  getProfileAiShare,
  getSquadAiShareRoster,
  resetSquadAiShares,
  resetSingleAthleteShare,
  isProfileAdmin,
  syncClubAiConfigToCloud,
  fetchClubAiConfigFromCloud,
  buildClubAiShareLink,
  type ProfileAiShare,
  type ClubAiConfig,
} from "../lib/aiQuota";
import { startAlarmLoop, say, stopSpeaking, beep, vibrate } from "../lib/sound";
import type { Member } from "../lib/club";
import type { ClubScheduleDay } from "../lib/schedule";
import type { Session } from "../lib/session";
import type { AthleteProfile } from "../lib/auth";
import {
  loadAthleteChatHistory,
  saveAthleteChatHistory,
  clearAthleteChatHistory,
} from "../lib/chatStorage";

interface AICoachHubProps {
  onClose: () => void;
  onRemoveAICoach?: () => void;
  members: Member[];
  schedule: ClubScheduleDay[];
  history: Session[];
  roleMode: "coach" | "athlete";
  currentAthlete?: AthleteProfile | null;
  serverUrl?: string;
  coachToken?: string;
  onOpenProfileModal?: () => void;
  onTriggerAlarmPreview?: () => void;
  onNavigateTab?: (tab: "today" | "session" | "runners" | "map" | "dispatch" | "club") => void;
  showToast: (msg: string) => void;
}

const PRESET_COMMANDS = [
  { label: "Analyze recent times", query: "Can you analyze our recent finishing times and past results?" },
  { label: "Who dropped pace?", query: "Who dropped pace or faded on the last run?" },
  { label: "Cadence Metronome", query: "Activate 180 SPM cadence metronome" },
  { label: "Shoe Wear Scanner", query: "Inspect shoe tread wear and foam creasing" },
  { label: "Race Time Predictor", query: "Predict my Soweto and Comrades race times from 5km PB" },
  { label: "Weather Pace Adjuster", query: "Adjust training pace for Highveld weather and 28C heat" },
  { label: "Morning Readiness", query: "Check my morning readiness and recovery score" },
  { label: "Heart Rate Zones", query: "Calculate my 5 personalized heart rate zones" },
  { label: "Generate 15km Route", query: "Generate a 15km perimeter route with elevation and GPX" },
  { label: "Fartlek Workout (Sync)", query: "Create a 40-minute Highveld fartlek ladder workout" },
  { label: "Highveld Nutrition Guide", query: "Show Highveld fueling and pre-run nutrition guide" },
  { label: "Transport Manifest", query: "Show away race transport manifest and reserve seat" },
  { label: "Club Trophies", query: "Show club trophy room and milestone achievements" },
  { label: "Relay Selector", query: "Pick our fastest 4x400m senior relay squad" },
  { label: "Pacing Card (Sub-40)", query: "Generate 10km Sub-40 kilometer split pacing card" },
  { label: "Injury Checker", query: "Triage shin splints injury and return-to-run rehab" },
  { label: "Set alarm for 05:00", query: "Set wake-up alarm for all athletes at 05:00 for the morning session" },
  { label: "Saturday 21.1km Long Run", query: "Schedule Saturday 21.1km Long Run at 05:00 from Freedom Drive Hub" },
  { label: "Post on WhatsApp", query: "Format official WhatsApp broadcast for Saturday morning run" },
  { label: "Join QR Code (5km)", query: "Generate Join QR Code for 5km training session" },
];

function ActionCard({
  action,
  testingAlarm,
  onToggleAlarm,
  onTriggerAlarmPreview,
  onNavigateTab,
  onClose,
  showToast,
  currentMetronomeSpm,
  onToggleMetronome,
  selectedSpm,
  onSelectSpm,
  handleDownloadGpx,
}: {
  action: CoachAction;
  testingAlarm: boolean;
  onToggleAlarm: () => void;
  onTriggerAlarmPreview?: () => void;
  onNavigateTab?: (tab: "today" | "session" | "runners" | "map" | "dispatch" | "club") => void;
  onClose: () => void;
  showToast: (msg: string) => void;
  currentMetronomeSpm: number | null;
  onToggleMetronome: (spm: number) => void;
  selectedSpm: number;
  onSelectSpm: (spm: number) => void;
  handleDownloadGpx: (filename: string, gpxData: string) => void;
}) {
  return (
    <div className="ipac-coach-action-card">
      <div className="ipac-coach-action-label">Action Executed: {action.description}</div>

      {/* Set Alarm Card */}
      {action.type === "set_alarm" && (
        <div className="ipac-coach-card-content">
          <div className="ipac-coach-alarm-time">{action.payload.time}</div>
          <div style={{ fontWeight: 700, margin: "2px 0" }}>{action.payload.title}</div>
          <div className="ipac-hint" style={{ margin: "0 0 8px" }}>
            Meetup: {action.payload.meetupPoint} • Distance: {action.payload.distanceKm} km
          </div>
          <div style={{ display: "flex", gap: "8px" }}>
            <button
              type="button"
              className="ipac-btn ipac-btn-outline"
              style={{ fontSize: "0.8rem", padding: "4px 8px" }}
              onClick={onToggleAlarm}
            >
              {testingAlarm ? "Stop Alarm Test" : "Test Alarm Sound"}
            </button>
            {onTriggerAlarmPreview && (
              <button
                type="button"
                className="ipac-btn ipac-btn-quiet"
                style={{ fontSize: "0.8rem", padding: "4px 8px" }}
                onClick={onTriggerAlarmPreview}
              >
                Preview Full Screen
              </button>
            )}
          </div>
        </div>
      )}

      {/* QR Code Action Card */}
      {action.type === "generate_qr" && (
        <div className="ipac-coach-card-content" style={{ textAlign: "center" }}>
          <div
            className="ipac-coach-qr-wrap"
            dangerouslySetInnerHTML={{
              // Always draw the QR here from the link; never insert HTML that came with a message.
              __html: action.payload.joinUrl ? qrSvg(String(action.payload.joinUrl)) : "",
            }}
          />
          <div style={{ fontSize: "0.85rem", marginTop: "6px" }}>
            Session Distance: <b>{action.payload.distanceKm} km</b>
          </div>
          <div style={{ fontSize: "0.75rem", color: "#94a3b8", wordBreak: "break-all", marginTop: "4px" }}>
            {action.payload.joinUrl}
          </div>
        </div>
      )}

      {/* Post Community Notice / WhatsApp Card */}
      {action.type === "post_community_notice" && (
        <div className="ipac-coach-card-content">
          <div style={{ fontSize: "0.8rem", color: "#38bdf8", fontWeight: 700, textTransform: "uppercase" }}>
            {action.payload.channel}
          </div>
          <blockquote className="ipac-coach-quote" style={{ whiteSpace: "pre-line" }}>{action.payload.text}</blockquote>
          <button
            type="button"
            className="ipac-btn ipac-btn-outline"
            style={{ fontSize: "0.8rem", padding: "4px 8px", marginTop: "6px" }}
            onClick={() => {
              if (navigator.clipboard?.writeText) {
                navigator.clipboard.writeText(action.payload.text);
              }
              showToast("Notice copied to clipboard for WhatsApp");
            }}
          >
            Copy for WhatsApp
          </button>
        </div>
      )}

      {/* Reserve Seat Card */}
      {action.type === "reserve_seat" && (
        <div className="ipac-coach-card-content">
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span className="ipac-coach-status-confirmed">CONFIRMED</span>
            <b>{action.payload.vehicle}</b>
          </div>
          <div className="ipac-hint" style={{ margin: "4px 0 0" }}>
            Passenger: {action.payload.athleteName} • Departure: 05:15 at Freedom Drive Hub
          </div>
        </div>
      )}

      {/* Squad Analysis Card */}
      {action.type === "analyze_squad" && (
        <div className="ipac-coach-card-content">
          <div style={{ fontSize: "0.85rem" }}>{action.payload.summary || action.description}</div>
          {onNavigateTab && (
            <button
              type="button"
              className="ipac-btn ipac-btn-outline"
              style={{ fontSize: "0.8rem", padding: "4px 8px", marginTop: "8px" }}
              onClick={() => {
                onClose();
                onNavigateTab("runners");
              }}
            >
              Inspect Roster in Runners Tab
            </button>
          )}
        </div>
      )}

      {/* Route Recommendation Card */}
      {action.type === "recommend_route" && (
        <div className="ipac-coach-card-content">
          <div style={{ fontWeight: 700, fontSize: "0.95rem" }}>
            {action.payload.routeName} ({action.payload.distanceKm} km)
          </div>
          <div style={{ fontSize: "0.85rem", color: "#cbd5e1", marginTop: "2px" }}>
            Elevation: +{action.payload.elevationGainM}m (Highveld Thin Air)
          </div>
          <div className="ipac-hint" style={{ margin: "4px 0 8px" }}>
            {action.payload.notes}
          </div>
          {onNavigateTab && (
            <button
              type="button"
              className="ipac-btn ipac-btn-outline"
              style={{ fontSize: "0.8rem", padding: "4px 8px" }}
              onClick={() => {
                onClose();
                onNavigateTab("map");
              }}
            >
              View Elevation &amp; Turns on Map
            </button>
          )}
        </div>
      )}

      {/* 1. Shoe Scan Card */}
      {action.type === "shoe_scan" && (
        <div className="ipac-coach-card-content ipac-coach-shoe-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <b>{action.payload.shoeModel}</b>
            <span className={`ipac-stat-badge ipac-stat-badge-${action.payload.injuryRisk === "High" ? "drop" : "warning"}`}>
              {action.payload.injuryRisk} Injury Risk
            </span>
          </div>
          <div className="ipac-shoe-km-meter" style={{ margin: "6px 0" }}>
            <div className="ipac-shoe-km-label">
              <span>Mileage: {action.payload.kmLogged} km</span>
              <span>Limit: {action.payload.thresholdKm} km</span>
            </div>
            <div className="ipac-shoe-progress-bar">
              <div
                className="ipac-shoe-progress-fill"
                style={{ width: `${Math.min(100, (action.payload.kmLogged / action.payload.thresholdKm) * 100)}%` }}
              />
            </div>
          </div>
          <div style={{ fontSize: "0.82rem", lineHeight: 1.4, margin: "6px 0" }}>
            <div>• <b>Outsole:</b> {action.payload.outsoleWear}</div>
            <div>• <b>Midsole:</b> {action.payload.midsoleCompression}</div>
            <div>• <b>Pronation:</b> {action.payload.pronationType}</div>
          </div>
          <div className="ipac-stat-details" style={{ color: "#b91c1c" }}>
            {action.payload.recommendation}
          </div>
        </div>
      )}

      {/* 2. Weather & Altitude Pace Adjuster */}
      {action.type === "weather_pace" && (
        <div className="ipac-coach-card-content">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontWeight: 800, fontSize: "0.85rem", color: "#0284c7" }}>
              Highveld Conditions: {action.payload.tempC}°C • {action.payload.humidityPct}% Humidity • {action.payload.altitudeM}m
            </span>
            <span className="ipac-stat-badge ipac-stat-badge-warning">{action.payload.heatIndexLevel}</span>
          </div>
          <div className="ipac-stat-metrics" style={{ margin: "8px 0" }}>
            <div className="ipac-stat-metric">
              <span className="ipac-stat-metric-label">Base Pace</span>
              <span className="ipac-stat-metric-val">{action.payload.basePace}</span>
            </div>
            <div className="ipac-stat-metric">
              <span className="ipac-stat-metric-label">Target Adjusted</span>
              <span className="ipac-stat-metric-val ipac-stat-time" style={{ color: "#d97706" }}>
                {action.payload.adjustedPace}
              </span>
            </div>
            <div className="ipac-stat-metric">
              <span className="ipac-stat-metric-label">Pace Offset</span>
              <span className="ipac-stat-metric-val">+{action.payload.differenceSec}s/km</span>
            </div>
          </div>
          <div style={{ fontSize: "0.8rem", color: "#475569", lineHeight: 1.35 }}>
            <div>• <b>Hydration:</b> {action.payload.hydrationTarget}</div>
            <div>• <b>Optimal Window:</b> {action.payload.optimalWindow}</div>
          </div>
        </div>
      )}

      {/* 3. GPX Route Generator */}
      {action.type === "gpx_route" && (
        <div className="ipac-coach-card-content">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <b>{action.payload.routeName}</b>
            <span className="ipac-stat-badge ipac-stat-badge-steady">{action.payload.distanceKm} km</span>
          </div>
          <div className="ipac-hint" style={{ margin: "4px 0" }}>
            Elevation Gain: +{action.payload.elevationGainM}m • Surface: {action.payload.surface}
          </div>
          <div style={{ fontSize: "0.8rem", margin: "6px 0", paddingLeft: "4px" }}>
            {action.payload.waypoints?.map((w: any, idx: number) => (
              <div key={idx} style={{ margin: "2px 0" }}>
                <span style={{ color: "#0284c7", fontWeight: 700 }}>km {w.km}:</span> {w.name} ({w.elevationM}m)
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: "8px", marginTop: "8px" }}>
            <button
              type="button"
              className="ipac-btn ipac-btn-primary"
              style={{ fontSize: "0.8rem", padding: "6px 12px" }}
              onClick={() => handleDownloadGpx(action.payload.gpxFilename, action.payload.gpxData)}
            >
              Download GPX File
            </button>
            {onNavigateTab && (
              <button
                type="button"
                className="ipac-btn ipac-btn-outline"
                style={{ fontSize: "0.8rem", padding: "6px 10px" }}
                onClick={() => {
                  onClose();
                  onNavigateTab("map");
                }}
              >
                Inspect Map
              </button>
            )}
          </div>
        </div>
      )}

      {/* 4. Morning Readiness Score */}
      {action.type === "readiness_score" && (
        <div className="ipac-coach-card-content">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <div className="ipac-readiness-circle">
                <span className="ipac-readiness-score-num">{action.payload.score}</span>
                <span className="ipac-readiness-score-denom">/10</span>
              </div>
              <div>
                <span className="ipac-stat-badge ipac-stat-badge-pb">{action.payload.status} Readiness</span>
                <div style={{ fontSize: "0.78rem", color: "#64748b", marginTop: "3px" }}>
                  Sleep: {action.payload.sleepHours}h • Resting HR: {action.payload.restingHrBpm} BPM
                </div>
              </div>
            </div>
          </div>
          <div className="ipac-stat-details" style={{ marginTop: "8px" }}>
            <div>• <b>Prescription:</b> {action.payload.workoutRecommendation}</div>
            <div>• <b>Contingency:</b> {action.payload.alternativeSession}</div>
          </div>
        </div>
      )}

      {/* 5. Race Time Predictor */}
      {action.type === "race_prediction" && (
        <div className="ipac-coach-card-content">
          <div style={{ fontWeight: 800, fontSize: "0.88rem", marginBottom: "4px" }}>
            Pete Riegel Championship Predictions (Baseline: 5km in {action.payload.baseTimeStr})
          </div>
          <div className="ipac-table-wrap" style={{ margin: "6px 0" }}>
            <table className="ipac-table" style={{ fontSize: "0.78rem", width: "100%" }}>
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Projected Time</th>
                  <th>Target Pace</th>
                </tr>
              </thead>
              <tbody>
                {action.payload.predictions?.map((p: any, idx: number) => (
                  <tr key={idx}>
                    <td><b>{p.race}</b></td>
                    <td style={{ fontFamily: "monospace", fontWeight: 700 }}>{p.timeStr}</td>
                    <td style={{ fontFamily: "monospace" }}>{p.paceStr}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 6. Relay Selector */}
      {action.type === "relay_selector" && (
        <div className="ipac-coach-card-content">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <b>{action.payload.eventName}</b>
            <span className="ipac-stat-badge ipac-stat-badge-pb">Projected: {action.payload.projectedTotalTime}</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "6px", margin: "8px 0" }}>
            {action.payload.legs?.map((leg: any, idx: number) => (
              <div key={idx} className="ipac-relay-leg-item">
                <span className="ipac-relay-leg-num">Leg {leg.leg}</span>
                <div style={{ flex: 1 }}>
                  <b>{leg.athlete}</b> (#{leg.bib}) • <span style={{ color: "#0284c7" }}>{leg.role}</span>
                  <div style={{ fontSize: "0.72rem", color: "#64748b" }}>{leg.tacticalReason}</div>
                </div>
                <span style={{ fontFamily: "monospace", fontWeight: 800 }}>{leg.splitTime}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 7. Heart Rate Zones */}
      {action.type === "hr_zones" && (
        <div className="ipac-coach-card-content">
          <div style={{ fontWeight: 800, fontSize: "0.88rem" }}>
            5-Zone Highveld Heart Rate Targets (Max HR: {action.payload.maxHr} BPM)
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "5px", margin: "8px 0" }}>
            {action.payload.zones?.map((z: any, idx: number) => (
              <div key={idx} className="ipac-hr-zone-row">
                <span className={`ipac-hr-zone-tag ipac-hr-zone-${idx + 1}`}>{z.zone}</span>
                <div style={{ flex: 1 }}>
                  <b>{z.name}</b> ({z.pctRange})
                  <div style={{ fontSize: "0.72rem", color: "#64748b" }}>{z.purpose}</div>
                </div>
                <span style={{ fontFamily: "monospace", fontWeight: 700 }}>{z.bpmRange}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 8. Nutrition Guide */}
      {action.type === "nutrition_guide" && (
        <div className="ipac-coach-card-content">
          <div style={{ fontWeight: 800, fontSize: "0.88rem", marginBottom: "6px" }}>
            Highveld Fueling &amp; Hydration Protocol
          </div>
          <div style={{ fontSize: "0.8rem", lineHeight: 1.4, display: "flex", flexDirection: "column", gap: "4px" }}>
            <div>• <b>Pre-Run ({action.payload.preRunTiming}):</b> {action.payload.preRunMeal}</div>
            <div>• <b>During Run (&gt;75 min):</b> {action.payload.intraRunFuel}</div>
            <div>• <b>Post-Run Recovery:</b> {action.payload.postRunMeal}</div>
            <div>• <b>Hydration Schedule:</b> {action.payload.hydrationSchedule}</div>
          </div>
          <div className="ipac-hint" style={{ marginTop: "6px" }}>
            {action.payload.highveldTip}
          </div>
        </div>
      )}

      {/* 9. Injury Triage */}
      {action.type === "injury_triage" && (
        <div className="ipac-coach-card-content">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <b>{action.payload.suspectedCondition}</b>
            <span className="ipac-stat-badge ipac-stat-badge-warning">{action.payload.severity} Severity</span>
          </div>
          <div style={{ fontSize: "0.82rem", margin: "6px 0" }}>
            <div>• <b>Immediate Action:</b> {action.payload.immediateAction}</div>
          </div>
          <div style={{ fontSize: "0.8rem", margin: "6px 0" }}>
            <b>Rehabilitation Exercises:</b>
            <ul style={{ margin: "4px 0", paddingLeft: "18px" }}>
              {action.payload.rehabExercises?.map((ex: string, idx: number) => (
                <li key={idx}>{ex}</li>
              ))}
            </ul>
          </div>
          <div style={{ fontSize: "0.78rem", color: "#0e7a3d", fontWeight: 700 }}>
            Return Criteria: {action.payload.returnCriteria}
          </div>
          <div className="ipac-hint" style={{ marginTop: "4px" }}>
            {action.payload.referralWarning}
          </div>
        </div>
      )}

      {/* 10. Pacing Card */}
      {action.type === "pacing_card" && (
        <div className="ipac-coach-card-content">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <b>{action.payload.raceName}</b>
            <span className="ipac-stat-badge ipac-stat-badge-pb">{action.payload.targetTime}</span>
          </div>
          <div className="ipac-hint" style={{ margin: "2px 0 6px" }}>
            Avg Pace: {action.payload.avgPace} • Strategy: {action.payload.strategy}
          </div>
          <div className="ipac-table-wrap" style={{ maxHeight: "200px", overflowY: "auto" }}>
            <table className="ipac-table" style={{ fontSize: "0.75rem", width: "100%" }}>
              <thead>
                <tr>
                  <th>Km</th>
                  <th>Split</th>
                  <th>Elapsed</th>
                  <th>Terrain / Tactics</th>
                </tr>
              </thead>
              <tbody>
                {action.payload.kmSplits?.map((s: any) => (
                  <tr key={s.km}>
                    <td><b>{s.km}</b></td>
                    <td style={{ fontFamily: "monospace" }}>{s.splitTime}</td>
                    <td style={{ fontFamily: "monospace", fontWeight: 700 }}>{s.cumulativeTime}</td>
                    <td>{s.elevationNote} {s.aidStation ? "• Water" : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 11. Audio Cue Card */}
      {action.type === "audio_cue" && (
        <div className="ipac-coach-card-content">
          <div style={{ fontWeight: 800, fontSize: "0.85rem", color: "#0284c7" }}>
            Tactical Audio Drop • Kilometer {action.payload.kmMarker}
          </div>
          <blockquote className="ipac-coach-quote">{action.payload.cueText}</blockquote>
          <button
            type="button"
            className="ipac-btn ipac-btn-primary"
            style={{ fontSize: "0.8rem", padding: "6px 12px", marginTop: "6px" }}
            onClick={() => {
              beep(880, 80);
              say(action.payload.cueText);
              showToast("Playing Coach Audio Drop");
            }}
          >
            Play Coach Audio Drop
          </button>
        </div>
      )}

      {/* 12. Cadence Metronome Widget */}
      {action.type === "cadence_metronome" && (
        <div className="ipac-coach-card-content ipac-coach-metronome-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <b>Cadence Metronome</b>
            <span className="ipac-stat-badge ipac-stat-badge-steady">
              {currentMetronomeSpm || action.payload.defaultSpm} SPM
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "12px", margin: "10px 0" }}>
            <input
              type="range"
              min={action.payload.minSpm}
              max={action.payload.maxSpm}
              value={selectedSpm}
              onChange={(e) => onSelectSpm(Number(e.target.value))}
              style={{ flex: 1 }}
            />
            <span style={{ fontFamily: "monospace", fontWeight: 800, minWidth: "55px" }}>
              {selectedSpm} SPM
            </span>
          </div>
          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
            <button
              type="button"
              className={`ipac-btn ${currentMetronomeSpm ? "ipac-btn-danger" : "ipac-btn-primary"}`}
              style={{ fontSize: "0.82rem", padding: "6px 14px" }}
              onClick={() => onToggleMetronome(selectedSpm)}
            >
              {currentMetronomeSpm ? "Stop Metronome" : "Start 180 SPM Beat"}
            </button>
            {currentMetronomeSpm && (
              <span className="ipac-metronome-pulse-dot" />
            )}
          </div>
          <div className="ipac-hint" style={{ marginTop: "6px" }}>
            {action.payload.benefits}
          </div>
        </div>
      )}

      {/* 13. Trophy Room */}
      {action.type === "trophy_room" && (
        <div className="ipac-coach-card-content">
          <div style={{ fontWeight: 800, fontSize: "0.88rem", marginBottom: "6px" }}>
            Club Honors &amp; Milestone Achievements
          </div>
          <div className="ipac-trophy-grid">
            {action.payload.trophies?.map((t: any, idx: number) => (
              <div key={idx} className="ipac-trophy-badge">
                <div className="ipac-trophy-icon" aria-hidden="true">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#eab308" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
                    <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
                    <path d="M4 22h16" />
                    <path d="M10 14.66V17c0 .55-.45 1-1 1H7c-.55 0-1 .45-1 1v1c0 .55.45 1 1 1h10c.55 0 1-.45 1-1v-1c0-.55-.45-1-1-1h-2c-.55 0-1-.45-1-1v-2.34" />
                    <path d="M6 4h12v5a6 6 0 0 1-12 0V4z" />
                  </svg>
                </div>
                <div style={{ fontWeight: 800, fontSize: "0.82rem" }}>{t.title}</div>
                <div style={{ fontSize: "0.74rem", color: "#0284c7" }}>{t.recipient}</div>
                <div style={{ fontSize: "0.7rem", color: "#64748b" }}>{t.achievement}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 14. Periodization Plan */}
      {action.type === "periodization_plan" && (
        <div className="ipac-coach-card-content">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <b>{action.payload.totalWeeks}-Week Championship Periodization</b>
            <span className="ipac-stat-badge ipac-stat-badge-steady">{action.payload.raceTarget}</span>
          </div>
          <div className="ipac-table-wrap" style={{ margin: "6px 0" }}>
            <table className="ipac-table" style={{ fontSize: "0.75rem", width: "100%" }}>
              <thead>
                <tr>
                  <th>Phase</th>
                  <th>Timeline</th>
                  <th>Weekly Km</th>
                  <th>Key Session</th>
                </tr>
              </thead>
              <tbody>
                {action.payload.phases?.map((p: any, idx: number) => (
                  <tr key={idx}>
                    <td><b>{p.phase}</b></td>
                    <td>{p.weeks}</td>
                    <td style={{ fontFamily: "monospace", fontWeight: 700 }}>{p.weeklyKm}</td>
                    <td>{p.keyWorkout}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 15. Workout Sync */}
      {action.type === "workout_sync" && (
        <div className="ipac-coach-card-content">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <b>{action.payload.workoutName}</b>
            <span className="ipac-stat-badge ipac-stat-badge-pb">{action.payload.totalMinutes} Min</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "4px", margin: "6px 0" }}>
            {action.payload.steps?.map((st: any, idx: number) => (
              <div key={idx} style={{ fontSize: "0.78rem", display: "flex", justifyContent: "space-between" }}>
                <span><b>{st.step}</b> ({st.durationMin}m)</span>
                <span style={{ fontFamily: "monospace" }}>{st.targetPace}</span>
              </div>
            ))}
          </div>
          <button
            type="button"
            className="ipac-btn ipac-btn-primary"
            style={{ fontSize: "0.82rem", padding: "6px 14px", marginTop: "6px" }}
            onClick={() => {
              onClose();
              if (onNavigateTab) onNavigateTab("session");
              showToast("Workout loaded into active interval session");
            }}
          >
            Sync to Workout Timer
          </button>
        </div>
      )}

      {/* 16. Transport Manifest */}
      {action.type === "transport_manifest" && (
        <div className="ipac-coach-card-content">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <b>{action.payload.destination}</b>
            <span className="ipac-stat-badge ipac-stat-badge-steady">R{action.payload.costPerRunnerZar} / Runner</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "6px", margin: "8px 0" }}>
            {action.payload.vans?.map((v: any, idx: number) => (
              <div key={idx} className="ipac-relay-leg-item">
                <span className="ipac-relay-leg-num">{v.name}</span>
                <div style={{ flex: 1 }}>
                  <b>Driver: {v.driver}</b> • Depart: {v.departureTime}
                  <div style={{ fontSize: "0.72rem", color: "#64748b" }}>Pickup: {v.pickupLocation}</div>
                </div>
                <span style={{ fontWeight: 800 }}>{v.booked} / {v.capacity} Seats</span>
              </div>
            ))}
          </div>
          <button
            type="button"
            className="ipac-btn ipac-btn-outline"
            style={{ fontSize: "0.8rem", padding: "4px 10px" }}
            onClick={() => showToast("Seat reservation confirmed")}
          >
            Reserve My Seat
          </button>
        </div>
      )}
    </div>
  );
}

function StructuredReportView({ report }: { report: CoachStructuredReport }) {
  return (
    <div className="ipac-report-container">
      <div className="ipac-report-header">
        <div className="ipac-report-title">{report.title}</div>
        {report.subtitle && <div className="ipac-report-sub">{report.subtitle}</div>}
      </div>
      <div className="ipac-report-list">
        {report.items.map((item, idx) => {
          const statusClass =
            item.status === "drop"
              ? "ipac-stat-card-drop"
              : item.status === "pb"
              ? "ipac-stat-card-pb"
              : item.status === "warning"
              ? "ipac-stat-card-warning"
              : "ipac-stat-card-steady";

          return (
            <div key={`${item.name}-${idx}`} className={`ipac-runner-stat-card ${statusClass}`}>
              <div className="ipac-stat-card-top">
                <div className="ipac-stat-runner-name">
                  <span className="ipac-stat-bullet" aria-hidden="true">•</span>
                  <b>{item.name}</b>
                  {item.bib && <span className="ipac-stat-bib">#{item.bib}</span>}
                </div>
                <span className={`ipac-stat-badge ipac-stat-badge-${item.status}`}>
                  {item.statusLabel}
                </span>
              </div>
              <div className="ipac-stat-metrics">
                <div className="ipac-stat-metric">
                  <span className="ipac-stat-metric-label">Finishing Time</span>
                  <span className="ipac-stat-metric-val ipac-stat-time">{item.timeStr}</span>
                </div>
                <div className="ipac-stat-metric">
                  <span className="ipac-stat-metric-label">Avg Pace</span>
                  <span className="ipac-stat-metric-val ipac-stat-pace">{item.paceStr}</span>
                </div>
                {item.distanceKm !== undefined && (
                  <div className="ipac-stat-metric">
                    <span className="ipac-stat-metric-label">Distance</span>
                    <span className="ipac-stat-metric-val">{item.distanceKm} km</span>
                  </div>
                )}
              </div>
              {item.details && (
                <div className="ipac-stat-details">
                  <span className="ipac-stat-detail-icon" aria-hidden="true">↳</span> {item.details}
                </div>
              )}
              {item.shoeInfo && (
                <div className="ipac-stat-shoe">
                  Gear: {item.shoeInfo}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {report.summaryNote && (
        <div className="ipac-report-summary-note">
          {report.summaryNote}
        </div>
      )}
    </div>
  );
}

export default function AICoachHub({
  onClose,
  onRemoveAICoach,
  members,
  schedule,
  history,
  roleMode,
  currentAthlete,
  serverUrl,
  coachToken,
  onOpenProfileModal,
  onTriggerAlarmPreview,
  onNavigateTab,
  showToast,
}: AICoachHubProps) {
  const [clubAiConfig, setClubAiConfig] = useState<ClubAiConfig>(() => loadClubAiConfig());
  const [profileShare, setProfileShare] = useState<ProfileAiShare>(() => getProfileAiShare(currentAthlete || null));
  const [squadRoster, setSquadRoster] = useState<ProfileAiShare[]>(() => getSquadAiShareRoster());
  const [showSquadRoster, setShowSquadRoster] = useState(false);
  const [dailyLimitInput, setDailyLimitInput] = useState<number>(() => loadClubAiConfig().defaultDailyLimit);
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const isAdmin = isProfileAdmin(currentAthlete || null);
  const serverOpts = { serverUrl, coachToken };

  const [apiKey, setApiKey] = useState(() => {
    const cfg = loadClubAiConfig();
    return cfg.apiKey || cfg.apiUrl || loadGeminiApiKey();
  });
  const [apiKeyInput, setApiKeyInput] = useState(() => {
    const cfg = loadClubAiConfig();
    return cfg.apiKey || cfg.apiUrl || loadGeminiApiKey();
  });
  const [keyTesting, setKeyTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ valid: boolean; message: string } | null>(null);
  const [lastCloudError, setLastCloudError] = useState<string | null>(null);
  const [showKeyDrawer, setShowKeyDrawer] = useState(false);
  const [inputVal, setInputVal] = useState("");
  const [loading, setLoading] = useState(false);
  const [testingAlarm, setTestingAlarm] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [listening, setListening] = useState(false);
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [metronomeSpm, setMetronomeSpm] = useState<number | null>(null);
  const [selectedSpm, setSelectedSpm] = useState<number>(180);

  const [isLiveCall, setIsLiveCall] = useState(false);
  const isLiveCallRef = useRef(false);
  const [callStatus, setCallStatus] = useState<"speaking" | "listening" | "thinking">("listening");

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stopAlarmRef = useRef<(() => void) | null>(null);
  const metronomeTimerRef = useRef<any>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const loadedAthleteIdRef = useRef<string>(currentAthlete?.id || "guest");

  const [messages, setMessages] = useState<CoachMessage[]>(() =>
    loadAthleteChatHistory(currentAthlete || null)
  );

  useEffect(() => {
    fetchClubAiConfigFromCloud(serverUrl).then((remoteCfg) => {
      if (remoteCfg) {
        setClubAiConfig(remoteCfg);
        const val = remoteCfg.apiKey || remoteCfg.apiUrl || "";
        if (val) {
          setApiKey(val);
          setApiKeyInput(val);
        }
        if (remoteCfg.defaultDailyLimit) {
          setDailyLimitInput(remoteCfg.defaultDailyLimit);
        }
        setProfileShare(getProfileAiShare(currentAthlete || null));
        setSquadRoster(getSquadAiShareRoster());
      }
    });
  }, [serverUrl]);

  const handleTestKey = async () => {
    let clean = apiKeyInput.trim().replace(/^["']|["']$/g, "");
    if (!clean) {
      setTestResult({ valid: false, message: "Please enter an API key or API link to test." });
      return;
    }
    setKeyTesting(true);
    setTestResult(null);
    try {
      const res = await validateGeminiApiKey(clean);
      if (res.valid) {
        setTestResult({
          valid: true,
          message: `Connected successfully (${res.model || "Gemini Flash"})!`,
        });
        const isUrl = /^https?:\/\//i.test(clean);
        const updatedCfg = saveClubAiConfig(
          {
            apiKey: isUrl ? "" : clean,
            apiUrl: isUrl ? clean : "",
            defaultDailyLimit: Number(dailyLimitInput) || 20,
          },
          currentAthlete,
          serverOpts
        );
        setApiKey(clean);
        setClubAiConfig(updatedCfg);
        setProfileShare(getProfileAiShare(currentAthlete || null));
        setSquadRoster(getSquadAiShareRoster());
        setLastCloudError(null);
        showToast("Club AI connection validated & saved for squad!");
      } else {
        setTestResult({
          valid: false,
          message: res.error || "Failed to validate key or endpoint link.",
        });
      }
    } catch (err: any) {
      setTestResult({
        valid: false,
        message: err?.message || "Network error when reaching AI endpoint.",
      });
    } finally {
      setKeyTesting(false);
    }
  };

  // Clean up voice call if component unmounts
  useEffect(() => {
    return () => {
      isLiveCallRef.current = false;
      stopSpeaking();
    };
  }, []);

  // Sync chat history and profile share when athlete profile changes (without overwriting across accounts)
  useEffect(() => {
    const nextId = currentAthlete?.id || "guest";
    loadedAthleteIdRef.current = nextId;
    setMessages(loadAthleteChatHistory(currentAthlete || null));
    setProfileShare(getProfileAiShare(currentAthlete || null));
    setSquadRoster(getSquadAiShareRoster());
  }, [currentAthlete?.id]);

  // Persist messages strictly to the currently loaded athlete bucket
  useEffect(() => {
    const activeId = currentAthlete?.id || "guest";
    if (messages.length > 0 && loadedAthleteIdRef.current === activeId) {
      saveAthleteChatHistory(currentAthlete || null, messages);
    }
  }, [messages, currentAthlete?.id]);

  const handleClearHistory = () => {
    const fresh = clearAthleteChatHistory(currentAthlete || null);
    setMessages(fresh);
    showToast("Private coaching chat history cleared");
  };

  const handleStartCall = () => {
    setIsLiveCall(true);
    isLiveCallRef.current = true;
    setCallStatus("speaking");
    beep(880, 80);
    const greeting = currentAthlete
      ? `Sanibonani ${currentAthlete.name}! This is the club's AI coach. I am a computer, not a person. What is on your mind?`
      : "Sanibonani! This is the club's AI coach. I am a computer, not a person. What is on your mind?";
    say(greeting, () => {
      if (isLiveCallRef.current) {
        setCallStatus("listening");
        startVoiceListening();
      }
    });
    showToast("Voice chat with the AI coach (not a real person)");
  };

  const handleEndCall = () => {
    setIsLiveCall(false);
    isLiveCallRef.current = false;
    stopSpeaking();
    setListening(false);
    beep(440, 100);
    showToast("Voice call ended");
  };

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  useEffect(() => {
    return () => {
      if (stopAlarmRef.current) {
        stopAlarmRef.current();
        stopAlarmRef.current = null;
      }
      if (metronomeTimerRef.current) {
        clearInterval(metronomeTimerRef.current);
        metronomeTimerRef.current = null;
      }
    };
  }, []);

  const toggleMetronome = (spm: number) => {
    if (metronomeSpm) {
      if (metronomeTimerRef.current) {
        clearInterval(metronomeTimerRef.current);
        metronomeTimerRef.current = null;
      }
      setMetronomeSpm(null);
    } else {
      setMetronomeSpm(spm);
      beep(1200, 20, 0.4);
      const intervalMs = Math.round(60000 / spm);
      metronomeTimerRef.current = setInterval(() => {
        beep(1200, 18, 0.35);
      }, intervalMs);
    }
  };

  const handleDownloadGpx = (filename: string, gpxData: string) => {
    const blob = new Blob([gpxData], { type: "application/gpx+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename || "IPAC_Highveld_15km.gpx";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast("Downloaded " + (filename || "route GPX"));
  };

  const startVoiceListening = () => {
    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast("Web Speech Recognition is not supported in this browser");
      return;
    }
    try {
      const recognition = new SpeechRec();
      recognition.lang = "en-ZA";
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setListening(true);
        if (isLiveCallRef.current) setCallStatus("listening");
        beep(880, 50);
      };
      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setInputVal(transcript);
        setListening(false);
        if (isLiveCallRef.current) setCallStatus("thinking");
        handleSend(transcript);
      };
      recognition.onerror = () => {
        setListening(false);
        if (isLiveCallRef.current) {
          setTimeout(() => {
            if (isLiveCallRef.current) startVoiceListening();
          }, 1200);
        }
      };
      recognition.onend = () => {
        setListening(false);
        if (isLiveCallRef.current && callStatus === "listening") {
          setTimeout(() => {
            if (isLiveCallRef.current) startVoiceListening();
          }, 600);
        }
      };
      recognition.start();
    } catch {
      setListening(false);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      setAttachedImage(dataUrl);
      showToast("Shoe outsole image staged for scan");
    };
    reader.readAsDataURL(file);
  };

  const handleToggleAlarm = () => {
    if (testingAlarm) {
      if (stopAlarmRef.current) {
        stopAlarmRef.current();
        stopAlarmRef.current = null;
      }
      setTestingAlarm(false);
    } else {
      stopAlarmRef.current = startAlarmLoop("pulse");
      setTestingAlarm(true);
      vibrate([300, 100, 300, 100, 500]);
    }
  };

  const handleSend = async (textToSend?: string) => {
    const imgToSend = attachedImage;
    let q = (textToSend !== undefined ? textToSend : inputVal).trim();
    if (!q && imgToSend) {
      q = "Please scan this shoe outsole photo for tread wear, pronation patterns, and injury risk.";
    }
    if (!q || loading) return;

    const userMsg: CoachMessage = {
      id: crypto.randomUUID(),
      role: "user",
      text: q,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      imageUrl: imgToSend || undefined,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputVal("");
    setAttachedImage(null);
    setLoading(true);
    vibrate(20);

    try {
      const response = await processCoachQuery(q, {
        members,
        history,
        schedule,
        roleMode,
        apiKey,
        athlete: currentAthlete || null,
        chatHistory: messages,
        attachedImage: imgToSend,
      });

      if (response.cloudError) {
        setLastCloudError(response.cloudError);
      } else if (response.source === "cloud") {
        setLastCloudError(null);
      }

      if (response.quotaShare) {
        setProfileShare(response.quotaShare);
        setSquadRoster(getSquadAiShareRoster());
      } else {
        setProfileShare(getProfileAiShare(currentAthlete || null));
      }

      setMessages((prev) => [...prev, response]);
      beep(880, 70);

      // Speak response: in Live Call, speak and auto-listen on completion; otherwise speak if voice enabled
      if (isLiveCallRef.current) {
        setCallStatus("speaking");
        say(response.text, () => {
          if (isLiveCallRef.current) {
            setCallStatus("listening");
            startVoiceListening();
          }
        });
      } else if (voiceEnabled) {
        say(response.text);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          role: "coach",
          text: "I encountered an issue processing that query. Operating on fallback offline mode.",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveKey = () => {
    let trimmed = apiKeyInput.trim();
    // Strip accidental wrapping quotes from copy-pasting
    if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
      trimmed = trimmed.slice(1, -1).trim();
    }
    const isUrl = /^https?:\/\//i.test(trimmed);
    const updated = saveClubAiConfig(
      {
        apiKey: trimmed && !isUrl ? trimmed : "",
        apiUrl: trimmed && isUrl ? trimmed : "",
        defaultDailyLimit: Number(dailyLimitInput) || 20,
      },
      currentAthlete,
      serverOpts
    );

    setClubAiConfig(updated);
    setApiKey(trimmed);
    setApiKeyInput(trimmed);
    setLastCloudError(null);
    setProfileShare(getProfileAiShare(currentAthlete || null));
    setSquadRoster(getSquadAiShareRoster());
    setShowKeyDrawer(false);
    showToast(
      trimmed
        ? `Club AI ${isUrl ? "API Link" : "Key"} saved & synced! Daily share: ${updated.defaultDailyLimit} per athlete.`
        : "Club AI cleared; operating on offline Highveld engine"
    );
  };

  const handleSyncToCloud = async () => {
    setSyncingCloud(true);
    setSyncNotice(null);
    try {
      const res = await syncClubAiConfigToCloud(clubAiConfig, serverOpts);
      if (res.ok) {
        setSyncNotice(res.message || "Synced club AI configuration to cloud successfully.");
        showToast("Club AI config synced across all squad devices.");
      } else {
        setSyncNotice(res.message || "Cloud sync notice: running local cache.");
      }
    } catch (err: any) {
      setSyncNotice(err?.message || "Cloud sync error");
    } finally {
      setSyncingCloud(false);
    }
  };

  const handleCopyShareLink = async () => {
    const baseUrl =
      typeof window !== "undefined"
        ? window.location.origin + window.location.pathname
        : "https://tearn1.github.io/Ivory-Park-Athletics-Club/";
    const shareUrl = buildClubAiShareLink(baseUrl, clubAiConfig);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      }
      setSyncNotice("Club AI Setup Link copied! Paste it into WhatsApp so teammates activate it in 1 tap.");
      showToast("Club AI Setup Link copied for squad!");
    } catch {
      setSyncNotice(`Share Link: ${shareUrl}`);
    }
  };

  const isShareExhausted = !profileShare.unlimited && profileShare.remaining <= 0;
  const isCustomGateway = Boolean(clubAiConfig.apiUrl) || /^https?:\/\//i.test(apiKey);
  const statusDotColor = isShareExhausted
    ? "#f59e0b"
    : apiKey && lastCloudError
    ? "#f59e0b"
    : apiKey
    ? "#10b981"
    : "#38bdf8";
  const statusBadgeText = isShareExhausted
    ? "Offline coach (Daily Share Used)"
    : apiKey && lastCloudError
    ? "Cloud API Notice (Local Fallback Active)"
    : apiKey && isCustomGateway
    ? "Live Cloud AI (Club Gateway Active)"
    : apiKey
    ? "Live Cloud AI (Gemini Flash Active)"
    : "Offline coach (Offline Ready)";

  return (
    <div className="ipac-scrim" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="ipac-sheet ipac-coach-hub-sheet" role="dialog" aria-modal="true" aria-label="AI coach">
        {/* Header */}
        <div className="ipac-coach-header">
          <div className="ipac-coach-title-wrap">
            <div className="ipac-coach-badge">
              <span
                className="ipac-coach-status-dot"
                style={{ background: statusDotColor }}
              />
              <span>{statusBadgeText}</span>
            </div>
            <h2>AI Coach</h2>
            <p className="ipac-hint" style={{ margin: 0 }}>
              Ivory Park Athletics Club • Club team
            </p>
            {currentAthlete ? (
              <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", marginTop: "4px" }}>
                <span
                  style={{
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    padding: "2px 8px",
                    borderRadius: "10px",
                    background: "rgba(16, 185, 129, 0.15)",
                    color: "#10b981",
                    border: "1px solid rgba(16, 185, 129, 0.3)",
                  }}
                >
                  Private Chat: {currentAthlete.name} (Bib {currentAthlete.bib})
                </span>
                {isAdmin ? (
                  <span
                    style={{
                      fontSize: "0.72rem",
                      fontWeight: 700,
                      padding: "2px 8px",
                      borderRadius: "10px",
                      background: "rgba(59, 130, 246, 0.15)",
                      color: "#60a5fa",
                      border: "1px solid rgba(59, 130, 246, 0.3)",
                    }}
                    title="Club Admin: Unlimited Cloud Inquiries"
                  >
                    Admin Share: Unlimited
                  </span>
                ) : (
                  <span
                    style={{
                      fontSize: "0.72rem",
                      fontWeight: 700,
                      padding: "2px 8px",
                      borderRadius: "10px",
                      background: profileShare.remaining > 0 ? "rgba(16, 185, 129, 0.15)" : "rgba(245, 158, 11, 0.15)",
                      color: profileShare.remaining > 0 ? "#10b981" : "#f59e0b",
                      border: `1px solid ${profileShare.remaining > 0 ? "rgba(16, 185, 129, 0.3)" : "rgba(245, 158, 11, 0.3)"}`,
                    }}
                    title={`Your daily cloud allocation: ${profileShare.usedToday} used, ${profileShare.remaining} left today`}
                  >
                    Daily Share: {profileShare.usedToday} / {profileShare.dailyLimit} inquiries used ({profileShare.remaining} left)
                  </span>
                )}
                {onOpenProfileModal && (
                  <button
                    type="button"
                    className="ipac-btn ipac-btn-quiet"
                    style={{ fontSize: "0.7rem", padding: "2px 6px" }}
                    onClick={onOpenProfileModal}
                  >
                    Switch Athlete
                  </button>
                )}
                <button
                  type="button"
                  className="ipac-btn ipac-btn-quiet"
                  style={{ fontSize: "0.7rem", padding: "2px 6px", color: "#94a3b8" }}
                  onClick={handleClearHistory}
                  title="Clear private chat history"
                >
                  Clear History
                </button>
              </div>
            ) : (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "4px 8px",
                  background: "rgba(59, 130, 246, 0.08)",
                  border: "1px solid rgba(59, 130, 246, 0.2)",
                  borderRadius: "6px",
                  fontSize: "0.74rem",
                  marginTop: "4px",
                  gap: "6px",
                }}
              >
                <span>Guest mode. Sign in to save private chats with The Gruvs &amp; Resident DB.</span>
                <span
                  style={{
                    fontSize: "0.7rem",
                    fontWeight: 700,
                    padding: "2px 6px",
                    borderRadius: "8px",
                    background: "rgba(245, 158, 11, 0.15)",
                    color: "#f59e0b",
                    border: "1px solid rgba(245, 158, 11, 0.3)",
                  }}
                  title="Guest runner daily cloud share"
                >
                  Guest Share: {profileShare.usedToday} / {profileShare.dailyLimit} used ({profileShare.remaining} left)
                </span>
                {onOpenProfileModal && (
                  <button
                    type="button"
                    className="ipac-btn ipac-btn-primary"
                    style={{ fontSize: "0.7rem", padding: "2px 8px", whiteSpace: "nowrap" }}
                    onClick={onOpenProfileModal}
                  >
                    Sign In
                  </button>
                )}
              </div>
            )}
          </div>
          <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
            <button
              type="button"
              className={`ipac-btn ${isLiveCall ? "ipac-btn-danger" : "ipac-btn-primary"}`}
              style={{
                fontSize: "0.8rem",
                padding: "6px 12px",
                display: "flex",
                alignItems: "center",
                gap: "6px",
                fontWeight: 700,
                background: isLiveCall ? "#ef4444" : "#10b981",
                borderColor: isLiveCall ? "#ef4444" : "#10b981",
                color: "#ffffff",
              }}
              title={isLiveCall ? "End live voice call" : "Start continuous hands-free voice call with Coach"}
              onClick={isLiveCall ? handleEndCall : handleStartCall}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
              </svg>
              <span>{isLiveCall ? "End Call" : "Live Call"}</span>
            </button>
            <button
              type="button"
              className="ipac-btn ipac-btn-quiet"
              style={{ fontSize: "0.8rem", padding: "6px 10px" }}
              title="Cloud AI Settings & Daily Share Status"
              onClick={() => setShowKeyDrawer((v) => !v)}
            >
              {isAdmin ? (showKeyDrawer ? "Hide AI Config" : "AI Settings") : (showKeyDrawer ? "Hide Status" : "AI Status")}
            </button>
            <button
              type="button"
              className="ipac-btn-icon-close"
              autoFocus
              aria-label="Close"
              title="Close"
              onClick={onClose}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        {/* Active Live Voice Call Overlay / Banner */}
        {isLiveCall && (
          <div
            style={{
              background: "linear-gradient(135deg, rgba(16, 185, 129, 0.2) 0%, rgba(56, 189, 248, 0.2) 100%)",
              borderBottom: "1px solid rgba(16, 185, 129, 0.4)",
              padding: "10px 16px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <span
                className="ipac-coach-status-dot"
                style={{
                  background: callStatus === "speaking" ? "#10b981" : callStatus === "listening" ? "#38bdf8" : "#f59e0b",
                  width: "12px",
                  height: "12px",
                }}
              />
              <div>
                <div style={{ fontWeight: 800, fontSize: "0.92rem" }}>
                  {callStatus === "speaking"
                    ? "The AI coach is speaking..."
                    : callStatus === "listening"
                    ? "Listening to you... (Speak now)"
                    : "Coach is thinking..."}
                </div>
                <div className="ipac-hint" style={{ fontSize: "0.74rem", margin: 0 }}>
                  Hands-free continuous conversation active. Speak naturally, no typing.
                </div>
              </div>
            </div>
            <button
              type="button"
              className="ipac-btn ipac-btn-danger"
              style={{ fontSize: "0.78rem", padding: "5px 12px", fontWeight: 700 }}
              onClick={handleEndCall}
            >
              End Call
            </button>
          </div>
        )}

        {/* API Key / AI Status Drawer */}
        {showKeyDrawer && (
          <div className="ipac-coach-key-drawer">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
              <label htmlFor={isAdmin ? "coach-key-input" : undefined} style={{ fontSize: "0.85rem", fontWeight: 700 }}>
                {isAdmin ? "Club AI Key or Custom API Link" : "Club AI Access & Daily Share Status"}
              </label>
              <small style={{ color: "#94a3b8" }}>
                {isAdmin ? "Google AI Studio / Custom Gateway" : "Managed by Club Admin"}
              </small>
            </div>

            {isAdmin ? (
              <>
                <div
                  style={{
                    fontSize: "0.76rem",
                    color: "#60a5fa",
                    marginBottom: "8px",
                    background: "rgba(59, 130, 246, 0.1)",
                    padding: "5px 10px",
                    borderRadius: "6px",
                    border: "1px solid rgba(59, 130, 246, 0.25)",
                  }}
                >
                  <b>Admin Configuration:</b> Saving a Gemini key or custom API gateway link configures it for this club, with each athlete receiving an independent daily cloud share.
                </div>

                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <input
                    id="coach-key-input"
                    type="text"
                    className="ipac-input"
                    placeholder="Paste AIzaSy... or https://custom-gateway/..."
                    value={apiKeyInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setApiKeyInput(val);
                      setTestResult(null);
                      const clean = val.trim().replace(/^["']|["']$/g, "");
                      if (clean.startsWith("AIza") && clean.length >= 35) {
                        const updatedCfg = saveClubAiConfig(
                          { apiKey: clean, apiUrl: "", defaultDailyLimit: Number(dailyLimitInput) || 20 },
                          currentAthlete,
                          serverOpts
                        );
                        setClubAiConfig(updatedCfg);
                        setApiKey(clean);
                        setLastCloudError(null);
                        showToast("Gemini API Key detected & saved! Live Cloud AI active.");
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleSaveKey();
                      }
                    }}
                    style={{ flex: 1, minWidth: "160px", fontFamily: "monospace", fontSize: "0.85rem" }}
                  />
                  <button
                    type="button"
                    className="ipac-btn ipac-btn-outline"
                    disabled={keyTesting || !apiKeyInput.trim()}
                    onClick={handleTestKey}
                    style={{ fontSize: "0.82rem" }}
                  >
                    {keyTesting ? "Testing..." : "Test Connection"}
                  </button>
                  <button type="button" className="ipac-btn ipac-btn-primary" onClick={handleSaveKey} style={{ fontSize: "0.82rem" }}>
                    Save for Squad
                  </button>
                  {apiKey && (
                    <button
                      type="button"
                      className="ipac-btn ipac-btn-outline"
                      onClick={() => {
                        setApiKeyInput("");
                        const updatedCfg = saveClubAiConfig(
                          { apiKey: "", apiUrl: "" },
                          currentAthlete,
                          serverOpts
                        );
                        try {
                          localStorage.removeItem("ipac_gemini_api_key");
                          localStorage.removeItem("ipac_gemini_api_url");
                        } catch {}
                        setApiKey("");
                        setTestResult(null);
                        setLastCloudError(null);
                        setClubAiConfig(updatedCfg);
                        showToast("Cleared API key; operating on offline Highveld engine");
                      }}
                      style={{ fontSize: "0.82rem" }}
                    >
                      Clear
                    </button>
                  )}
                </div>

                {apiKey && (
                  <div style={{ marginTop: "8px", display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                    <button
                      type="button"
                      className="ipac-btn ipac-btn-outline"
                      style={{ fontSize: "0.78rem", padding: "4px 10px", borderColor: "#38bdf8", color: "#38bdf8" }}
                      onClick={handleCopyShareLink}
                    >
                      Copy Club AI Setup Link
                    </button>
                    <span style={{ fontSize: "0.72rem", color: "#94a3b8" }}>
                      1-tap link to activate this club key/gateway on teammates' phones.
                    </span>
                  </div>
                )}
              </>
            ) : (
              <div
                style={{
                  fontSize: "0.78rem",
                  color: "#cbd5e1",
                  marginBottom: "8px",
                  background: "rgba(15, 23, 42, 0.45)",
                  padding: "8px 10px",
                  borderRadius: "8px",
                  border: "1px solid rgba(148, 163, 184, 0.2)",
                  lineHeight: 1.45,
                }}
              >
                <div>
                  <b>Connection Status:</b>{" "}
                  <span style={{ color: apiKey ? "#10b981" : "#38bdf8" }}>
                    {apiKey ? (isCustomGateway ? "Connected via Club AI Gateway" : "Connected via Club Gemini Flash") : "Offline coach (No Cloud Key Configured)"}
                  </span>
                </div>
                <div style={{ color: "#94a3b8", marginTop: "2px" }}>
                  Managed centrally by Coach Siyavuya Thomas &amp; Team IT Lead Asemahle Nkwali. You automatically keep your own independent daily cloud share ({profileShare.usedToday} / {profileShare.dailyLimit} used today).
                </div>
              </div>
            )}

            {testResult && (
              <div
                style={{
                  marginTop: "8px",
                  padding: "6px 10px",
                  borderRadius: "8px",
                  background: testResult.valid ? "rgba(16, 185, 129, 0.15)" : "rgba(239, 68, 68, 0.15)",
                  border: `1px solid ${testResult.valid ? "rgba(16, 185, 129, 0.35)" : "rgba(239, 68, 68, 0.35)"}`,
                  color: testResult.valid ? "#10b981" : "#ef4444",
                  fontSize: "0.8rem",
                }}
              >
                <b>{testResult.valid ? "Connection Validated: " : "Connection Error: "}</b>
                {testResult.message}
              </div>
            )}

            {/* Squad Quota Controls & Share Roster */}
            <div
              style={{
                marginTop: "12px",
                padding: "10px",
                background: "rgba(255, 255, 255, 0.03)",
                border: "1px solid rgba(255, 255, 255, 0.08)",
                borderRadius: "8px",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                <div>
                  <div style={{ fontSize: "0.82rem", fontWeight: 700 }}>Per-Profile Daily Share Allocation</div>
                  <div style={{ fontSize: "0.72rem", color: "#94a3b8" }}>
                    Limits cloud inquiries per athlete per day to ensure fair access and prevent rate limits.
                  </div>
                </div>
                {isAdmin ? (
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <select
                      className="ipac-input"
                      style={{ fontSize: "0.8rem", padding: "4px 8px" }}
                      value={dailyLimitInput}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setDailyLimitInput(val);
                        const updated = saveClubAiConfig({ defaultDailyLimit: val }, currentAthlete, serverOpts);
                        setClubAiConfig(updated);
                        setProfileShare(getProfileAiShare(currentAthlete || null));
                        setSquadRoster(getSquadAiShareRoster());
                        showToast(`Daily share set to ${val >= 99999 ? "Unlimited" : val} inquiries per athlete`);
                      }}
                    >
                      <option value={10}>10 inquiries / day</option>
                      <option value={20}>20 inquiries / day (Recommended)</option>
                      <option value={30}>30 inquiries / day</option>
                      <option value={50}>50 inquiries / day</option>
                      <option value={100}>100 inquiries / day</option>
                      <option value={999999}>Unlimited</option>
                    </select>
                  </div>
                ) : (
                  <span style={{ fontSize: "0.78rem", fontWeight: 600, color: "#38bdf8" }}>
                    {clubAiConfig.defaultDailyLimit >= 99999 ? "Unlimited" : `${clubAiConfig.defaultDailyLimit} inquiries / day`}
                  </span>
                )}
              </div>

              {/* Squad AI Share Roster Accordion */}
              <div style={{ marginTop: "10px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px" }}>
                  <button
                    type="button"
                    className="ipac-btn ipac-btn-quiet"
                    style={{ fontSize: "0.75rem", padding: "4px 8px", color: "#38bdf8" }}
                    onClick={() => {
                      setSquadRoster(getSquadAiShareRoster());
                      setShowSquadRoster(!showSquadRoster);
                    }}
                  >
                    {showSquadRoster ? "Hide Squad Share Roster" : `View Squad AI Share Roster (${squadRoster.length} Athletes)`}
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      className="ipac-btn ipac-btn-outline"
                      style={{ fontSize: "0.72rem", padding: "2px 8px" }}
                      onClick={() => {
                        resetSquadAiShares();
                        setProfileShare(getProfileAiShare(currentAthlete || null));
                        setSquadRoster(getSquadAiShareRoster());
                        showToast("All squad daily shares reset to fresh allocation!");
                      }}
                    >
                      Reset All Shares Today
                    </button>
                  )}
                </div>

                {showSquadRoster && (
                  <div style={{ marginTop: "8px", maxHeight: "180px", overflowY: "auto", border: "1px solid rgba(255, 255, 255, 0.1)", borderRadius: "6px" }}>
                    <table style={{ width: "100%", fontSize: "0.75rem", borderCollapse: "collapse" }}>
                      <thead>
                        <tr style={{ background: "rgba(255, 255, 255, 0.05)", textAlign: "left" }}>
                          <th style={{ padding: "6px 8px" }}>Bib</th>
                          <th style={{ padding: "6px 8px" }}>Athlete</th>
                          <th style={{ padding: "6px 8px" }}>Today's Usage</th>
                          <th style={{ padding: "6px 8px" }}>Share Status</th>
                          {isAdmin && <th style={{ padding: "6px 8px", textAlign: "right" }}>Action</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {squadRoster.map((item) => (
                          <tr key={item.profileId} style={{ borderBottom: "1px solid rgba(255, 255, 255, 0.05)" }}>
                            <td style={{ padding: "6px 8px", fontWeight: 700 }}>{item.bib}</td>
                            <td style={{ padding: "6px 8px" }}>{item.name}</td>
                            <td style={{ padding: "6px 8px" }}>
                              {item.unlimited ? "Unlimited" : `${item.usedToday} / ${item.dailyLimit} used`}
                            </td>
                            <td style={{ padding: "6px 8px" }}>
                              <span
                                style={{
                                  fontSize: "0.68rem",
                                  padding: "1px 6px",
                                  borderRadius: "8px",
                                  background: item.unlimited
                                    ? "rgba(59, 130, 246, 0.15)"
                                    : item.remaining > 0
                                    ? "rgba(16, 185, 129, 0.15)"
                                    : "rgba(239, 68, 68, 0.15)",
                                  color: item.unlimited ? "#60a5fa" : item.remaining > 0 ? "#10b981" : "#ef4444",
                                }}
                              >
                                {item.unlimited ? "Admin Unlimited" : item.remaining > 0 ? `${item.remaining} left` : "Limit Reached"}
                              </span>
                            </td>
                            {isAdmin && (
                              <td style={{ padding: "6px 8px", textAlign: "right" }}>
                                <button
                                  type="button"
                                  className="ipac-btn ipac-btn-quiet"
                                  style={{ fontSize: "0.68rem", padding: "1px 6px" }}
                                  onClick={() => {
                                    resetSingleAthleteShare(item.profileId);
                                    setProfileShare(getProfileAiShare(currentAthlete || null));
                                    setSquadRoster(getSquadAiShareRoster());
                                    showToast(`Reset share for ${item.name}`);
                                  }}
                                >
                                  Reset
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* Cloud Sync Status */}
            <div
              style={{
                marginTop: "10px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "6px",
                fontSize: "0.75rem",
                color: "#94a3b8",
              }}
            >
              <div>
                {clubAiConfig.updatedBy ? (
                  <span>Club AI Configured by: <b style={{ color: "#e2e8f0" }}>{clubAiConfig.updatedBy}</b></span>
                ) : (
                  <span>Squad AI: Ready to configure</span>
                )}
              </div>
              {isAdmin && (
                <button
                  type="button"
                  className="ipac-btn ipac-btn-quiet"
                  style={{ fontSize: "0.72rem", padding: "2px 6px" }}
                  disabled={syncingCloud}
                  onClick={handleSyncToCloud}
                >
                  {syncingCloud ? "Syncing..." : "Sync to Club Cloud"}
                </button>
              )}
            </div>

            {syncNotice && (
              <div style={{ marginTop: "4px", fontSize: "0.72rem", color: "#38bdf8" }}>
                {syncNotice}
              </div>
            )}

            <div
              style={{
                marginTop: "12px",
                paddingTop: "10px",
                borderTop: "1px solid rgba(255, 255, 255, 0.1)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "8px",
              }}
            >
              <div>
                <div style={{ fontSize: "0.8rem", fontWeight: 700, color: "#cbd5e1" }}>Don't want AI in the app?</div>
                <div style={{ fontSize: "0.72rem", color: "#94a3b8" }}>
                  Remove AI Coach buttons, speed dial, and voice assistant completely.
                </div>
              </div>
              <button
                type="button"
                className="ipac-btn ipac-btn-danger"
                style={{ fontSize: "0.75rem", padding: "4px 10px" }}
                onClick={() => {
                  if (onRemoveAICoach) {
                    onRemoveAICoach();
                  } else {
                    onClose();
                  }
                }}
              >
                Remove AI Coach from App
              </button>
            </div>
          </div>
        )}

        {lastCloudError && (
          <div
            style={{
              background: "rgba(245, 158, 11, 0.12)",
              border: "1px solid rgba(245, 158, 11, 0.3)",
              borderRadius: "8px",
              padding: "6px 10px",
              margin: "0 16px 8px",
              fontSize: "0.78rem",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <div>
              <span style={{ fontWeight: 700, color: "#f59e0b" }}>Cloud API Notice:</span>{" "}
              <span style={{ color: "#cbd5e1" }}>{lastCloudError}</span>
              <span style={{ color: "#94a3b8", display: "block", fontSize: "0.72rem" }}>
                Operating on Offline coach. Check or re-test key in API Key settings if needed.
              </span>
            </div>
            <button
              type="button"
              className="ipac-btn ipac-btn-quiet"
              style={{ fontSize: "0.7rem", padding: "2px 6px" }}
              onClick={() => setLastCloudError(null)}
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Preset Command Chips */}
        <div className="ipac-coach-presets" role="toolbar" aria-label="Quick Coach Actions">
          {PRESET_COMMANDS.map((cmd) => (
            <button
              key={cmd.label}
              type="button"
              className="ipac-coach-chip"
              onClick={() => handleSend(cmd.query)}
              disabled={loading}
            >
              {cmd.label}
            </button>
          ))}
        </div>

        {/* Conversation Stream */}
        <div className="ipac-coach-messages" ref={chatScrollRef} role="log" aria-live="polite">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`ipac-coach-msg ${m.role === "coach" ? "ipac-coach-msg-coach" : "ipac-coach-msg-user"}`}
            >
              <div className="ipac-coach-msg-header">
                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <b>{m.role === "coach" ? "AI Coach" : "You"}</b>
                  {m.role === "coach" && (
                    <span
                      style={{
                        fontSize: "0.68rem",
                        fontWeight: 700,
                        padding: "1px 6px",
                        borderRadius: "10px",
                        background: m.source === "cloud" ? "rgba(16, 185, 129, 0.15)" : "rgba(56, 189, 248, 0.15)",
                        color: m.source === "cloud" ? "#10b981" : "#38bdf8",
                        border: `1px solid ${m.source === "cloud" ? "rgba(16, 185, 129, 0.3)" : "rgba(56, 189, 248, 0.3)"}`,
                      }}
                    >
                      {m.source === "cloud" ? (m.modelUsed || "Gemini Flash") : "Offline coach"}
                    </span>
                  )}
                </div>
                <span className="ipac-coach-msg-time">{m.timestamp}</span>
              </div>
              {m.cloudError && (
                <div
                  style={{
                    fontSize: "0.72rem",
                    color: "#f59e0b",
                    background: "rgba(245, 158, 11, 0.1)",
                    border: "1px solid rgba(245, 158, 11, 0.25)",
                    borderRadius: "6px",
                    padding: "3px 8px",
                    margin: "4px 0",
                  }}
                >
                  Cloud Notice: {m.cloudError} (Handled via Highveld Engine)
                </div>
              )}
              <div className="ipac-coach-msg-body">{m.text}</div>

              {m.imageUrl && (
                <div className="ipac-coach-msg-image-wrap">
                  <img src={m.imageUrl} alt="Shoe scan attachment" className="ipac-coach-msg-image" />
                </div>
              )}

              {m.report && <StructuredReportView report={m.report} />}

              {m.action && (
                <ActionCard
                  action={m.action}
                  testingAlarm={testingAlarm}
                  onToggleAlarm={handleToggleAlarm}
                  onTriggerAlarmPreview={onTriggerAlarmPreview}
                  onNavigateTab={onNavigateTab}
                  onClose={onClose}
                  showToast={showToast}
                  currentMetronomeSpm={metronomeSpm}
                  onToggleMetronome={toggleMetronome}
                  selectedSpm={selectedSpm}
                  onSelectSpm={setSelectedSpm}
                  handleDownloadGpx={handleDownloadGpx}
                />
              )}
            </div>
          ))}
          {loading && (
            <div className="ipac-coach-msg ipac-coach-msg-coach">
              <div className="ipac-coach-msg-header">
                <b>AI Coach</b>
              </div>
              <div className="ipac-coach-msg-body ipac-coach-thinking">
                Consulting training log and executing command...
              </div>
            </div>
          )}
        </div>

        {/* Image Attachment Preview */}
        {attachedImage && (
          <div className="ipac-coach-attached-preview">
            <img src={attachedImage} alt="Staged scan" className="ipac-coach-preview-thumb" />
            <span style={{ fontSize: "0.78rem" }}>Shoe outsole photo attached for scan</span>
            <button
              type="button"
              className="ipac-btn-remove-thumb"
              onClick={() => setAttachedImage(null)}
              aria-label="Remove image"
            >
              ×
            </button>
          </div>
        )}

        {/* Input Bar */}
        <form
          className="ipac-coach-input-form"
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
        >
          {/* Photo attach button */}
          <input
            type="file"
            ref={fileInputRef}
            style={{ display: "none" }}
            accept="image/*"
            onChange={handleImageUpload}
          />
          <button
            type="button"
            className="ipac-btn ipac-btn-quiet ipac-coach-tool-btn"
            title="Upload and scan shoe photo"
            aria-label="Upload shoe photo"
            onClick={() => fileInputRef.current?.click()}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
              <circle cx="12" cy="13" r="4" />
            </svg>
          </button>

          {/* Hands-Free Live Voice Call Button */}
          <button
            type="button"
            className={`ipac-btn ipac-btn-quiet ipac-coach-tool-btn ${isLiveCall ? "ipac-btn-danger" : ""}`}
            style={isLiveCall ? { background: "#ef4444", color: "#ffffff" } : undefined}
            title={isLiveCall ? "End live voice call" : "Start hands-free continuous voice call with Coach"}
            aria-label={isLiveCall ? "End live voice call" : "Start live voice call"}
            onClick={isLiveCall ? handleEndCall : handleStartCall}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
            </svg>
          </button>

          {/* Voice Mic Dictation Button */}
          <button
            type="button"
            className={`ipac-btn ipac-btn-quiet ipac-coach-tool-btn ${listening ? "ipac-coach-mic-active" : ""}`}
            title={listening ? "Listening to voice..." : "Speak command (Voice dictation)"}
            aria-label={listening ? "Listening to voice" : "Speak command"}
            onClick={startVoiceListening}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
              <line x1="12" y1="19" x2="12" y2="23" />
              <line x1="8" y1="23" x2="16" y2="23" />
            </svg>
          </button>

          {/* Voice Speaker Toggle */}
          <button
            type="button"
            className={`ipac-btn ipac-btn-quiet ipac-coach-tool-btn ${voiceEnabled ? "ipac-coach-speaker-on" : ""}`}
            title={voiceEnabled ? "Voice audio responses enabled" : "Voice audio responses muted"}
            aria-label="Toggle voice responses"
            onClick={() => setVoiceEnabled((v) => !v)}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              {voiceEnabled ? (
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
              ) : (
                <line x1="23" y1="9" x2="17" y2="15" />
              )}
            </svg>
          </button>

          <input
            type="text"
            className="ipac-input ipac-coach-text-input"
            placeholder={listening ? "Listening to voice... speak now" : "Command coach (e.g. 'Cadence metronome', 'Predict race times')..."}
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            disabled={loading}
          />
          <button
            type="submit"
            className="ipac-btn ipac-btn-primary"
            style={{ fontWeight: 700, padding: "0 18px", minHeight: "44px" }}
            disabled={(!inputVal.trim() && !attachedImage) || loading}
          >
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
