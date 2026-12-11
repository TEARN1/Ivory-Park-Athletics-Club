import { useState } from "react";
import { qrSvg } from "../lib/join";

/** "Get the app" sheet: QR code, link and the install button. */
export default function InstallDialog({ athleteTestLink, deferredPrompt, setDeferredPrompt, onClose }: { athleteTestLink: string; deferredPrompt: any; setDeferredPrompt: (p: any) => void; onClose: () => void }) {
  const setShowInstall = (v: boolean) => { if (!v) onClose(); };
  const [copiedAppUrl, setCopiedAppUrl] = useState(false);
  return (
        <div className="ipac-scrim" onClick={(e) => e.target === e.currentTarget && setShowInstall(false)}>
          <div className="ipac-sheet ipac-install-sheet" role="dialog" aria-modal="true" aria-label="Get Ivory Park Athletics Club App">
            <div className="ipac-sheet-head">
              <h2>Get Ivory Park Athletics App</h2>
              <button className="ipac-btn-icon-close" autoFocus aria-label="Close modal" onClick={() => setShowInstall(false)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
            <p className="ipac-hint" style={{ marginTop: 0 }}>
              Scan the QR code with your phone camera or share the link to test and install Ivory Park Athletics Club directly onto athlete devices.
            </p>
            <div className="ipac-test-link-banner">
              <span className="ipac-test-link-label">
                Athlete Testing Link (Live HTTPS)
              </span>
              <a
                href={athleteTestLink}
                target="_blank"
                rel="noreferrer"
                className="ipac-test-link-url"
              >
                {athleteTestLink}
              </a>
            </div>
            <div className="ipac-qr" role="img" aria-label="QR code to install app" dangerouslySetInnerHTML={{ __html: qrSvg(athleteTestLink) }} />
            {deferredPrompt && (
              <button
                className="ipac-btn ipac-btn-hero ipac-btn-wide"
                style={{ marginTop: "14px", minHeight: "44px" }}
                onClick={() => {
                  deferredPrompt.prompt();
                  deferredPrompt.userChoice.then((choice: any) => { if (choice.outcome === "accepted") setDeferredPrompt(null); });
                }}
              >
                Install App to Device
              </button>
            )}
            <div className="ipac-install-guide">
              <div className="ipac-guide-col">
                <b>Android / Chrome</b>
                <p>Scan QR code &gt; Tap browser menu ⋮ &gt; Tap <b>Install app</b> or <b>Add to Home Screen</b>.</p>
              </div>
              <div className="ipac-guide-col">
                <b>iPhone / Safari</b>
                <p>Scan QR code &gt; Tap Share button ⎋ &gt; Scroll down &gt; Tap <b>Add to Home Screen</b>.</p>
              </div>
            </div>
            <div className="ipac-row2" style={{ marginTop: "10px" }}>
              <button
                className="ipac-btn ipac-btn-outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(athleteTestLink);
                    setCopiedAppUrl(true);
                    setTimeout(() => setCopiedAppUrl(false), 2500);
                  } catch {}
                }}
              >
                {copiedAppUrl ? "Link Copied" : "Copy App Link"}
              </button>
              {typeof navigator.share === "function" && (
                <button
                  className="ipac-btn ipac-btn-primary"
                  onClick={() =>
                    navigator
                      .share({
                        title: "Ivory Park Athletics Club App",
                        text: "Test Ivory Park Athletics Club app for live tracking, routes, and race timing:",
                        url: athleteTestLink,
                      })
                      .catch(() => {})
                  }
                >
                  Share via WhatsApp
                </button>
              )}
            </div>
            <p className="ipac-hint" style={{ textAlign: "center", marginTop: "12px", fontSize: "0.8rem" }}>
              Works 100% offline on road runs once installed — zero mobile data required.
            </p>
          </div>
        </div>
  );
}
