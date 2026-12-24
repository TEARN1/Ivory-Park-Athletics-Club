import { useEffect, useRef, useState } from "react";

interface HumanCheckModalProps {
  open: boolean;
  turnstileSiteKey?: string;
  powChallenge?: string;
  onVerified: (proof: { turnstileToken?: string; powChallenge?: string; powNonce?: string }) => void;
  onCancel: () => void;
}

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: Record<string, unknown>) => string;
      remove?: (widgetId: string) => void;
    };
  }
}

export function HumanCheckModal({
  open,
  turnstileSiteKey,
  powChallenge,
  onVerified,
  onCancel,
}: HumanCheckModalProps) {
  const widgetRef = useRef<HTMLDivElement | null>(null);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!open || !turnstileSiteKey || !widgetRef.current) return;
    let widgetId: string | undefined;
    const render = () => {
      if (!widgetRef.current || !window.turnstile) return;
      widgetId = window.turnstile.render(widgetRef.current, {
        sitekey: turnstileSiteKey,
        callback: (token: string) => onVerified({ turnstileToken: token }),
        "error-callback": () => setErr("Verification widget unavailable — use the checkbox below."),
      });
    };
    if (window.turnstile) {
      render();
    } else {
      const s = document.createElement("script");
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      s.async = true;
      s.defer = true;
      s.onload = render;
      s.onerror = () => setErr("Turnstile unreachable — use the checkbox below.");
      document.head.appendChild(s);
    }
    return () => {
      if (widgetId && window.turnstile?.remove) window.turnstile.remove(widgetId);
    };
  }, [open, turnstileSiteKey, onVerified]);

  if (!open) return null;

  const confirm = async () => {
    setBusy(true);
    setErr("");
    try {
      setChecked(true);
      let powNonce: string | undefined;
      if (powChallenge && typeof crypto !== "undefined" && crypto.subtle) {
        const [salt, diffStr] = powChallenge.split("|");
        const prefix = "0".repeat(Math.min(6, Math.max(1, parseInt(diffStr, 10) || 4)));
        const enc = new TextEncoder();
        for (let i = 0; i < 1_000_000; i++) {
          const buf = await crypto.subtle.digest("SHA-256", enc.encode(`${salt}${i}`));
          const hex = Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
          if (hex.startsWith(prefix)) {
            powNonce = String(i);
            break;
          }
        }
      }
      onVerified({ powChallenge, powNonce });
    } catch {
      setChecked(false);
      setErr("Verification failed. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Confirm you are not a robot"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "rgba(2, 6, 23, 0.72)",
        padding: 16,
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 380,
          background: "#0f172a",
          color: "#f8fafc",
          border: "1px solid rgba(148,163,184,0.3)",
          borderRadius: 14,
          padding: 20,
        }}
      >
        <h3 style={{ margin: "0 0 6px", fontSize: 16, fontWeight: 700 }}>Confirm you are not a robot</h3>
        <p style={{ margin: "0 0 14px", fontSize: 13, color: "#cbd5e1" }}>
          CyPee noticed unusual activity and needs one quick check before continuing.
        </p>
        {turnstileSiteKey ? <div ref={widgetRef} style={{ marginBottom: 12 }} /> : null}
        <button
          type="button"
          disabled={busy}
          onClick={() => void confirm()}
          style={{
            width: "100%",
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "12px 14px",
            borderRadius: 10,
            border: "1px solid #334155",
            background: "#1e293b",
            color: "#f8fafc",
            fontSize: 14,
            fontWeight: 600,
            cursor: busy ? "wait" : "pointer",
          }}
        >
          <span
            aria-hidden="true"
            style={{
              width: 18,
              height: 18,
              borderRadius: 4,
              border: "2px solid #22c55e",
              background: checked ? "#22c55e" : "transparent",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#0f172a",
              fontSize: 12,
              fontWeight: 900,
            }}
          >
            {checked ? "✓" : ""}
          </span>
          <span>{busy ? "Verifying…" : "I am not a robot"}</span>
        </button>
        {err ? <p style={{ margin: "10px 0 0", fontSize: 12, color: "#fca5a5" }}>{err}</p> : null}
        <button
          type="button"
          onClick={onCancel}
          style={{
            marginTop: 12,
            width: "100%",
            padding: 6,
            background: "none",
            border: "none",
            color: "#94a3b8",
            fontSize: 12,
            cursor: "pointer",
            textDecoration: "underline",
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
