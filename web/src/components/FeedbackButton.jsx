import React, { useEffect, useState } from "react";
import { api } from "../api.js";

// Opens the feedback box from anywhere on the page, optionally pre-filled.
export function openFeedback(text = "") {
  window.dispatchEvent(new CustomEvent("np-intel:feedback", { detail: text }));
}

// Lets testers tell the admin what they think, from any page. In the admin's
// "view as" mode it sends too, marked as a test from the admin.
export default function FeedbackButton({ preview = false }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const handler = (event) => {
      setOpen(true);
      setStatus("");
      if (event.detail) setMessage((current) => current || event.detail);
    };
    window.addEventListener("np-intel:feedback", handler);
    return () => window.removeEventListener("np-intel:feedback", handler);
  }, []);

  async function send() {
    setBusy(true);
    try {
      await api.sendFeedback(preview ? `[test from admin view] ${message.trim()}` : message.trim(), window.location.hash || "#/");
      setMessage("");
      setStatus(preview ? "Sent as a test. It's on your Admin page under your own name." : "Thanks! Sent.");
    } catch (error) {
      setStatus(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="secondary" onClick={() => { setOpen(true); setStatus(""); }}>💬 Share feedback</button>
      {open && (
        <div className="modal-backdrop" onClick={() => setOpen(false)}>
          <div className="modal card" role="dialog" aria-label="Feedback" onClick={(event) => event.stopPropagation()}>
            <div className="section-head">
              <h2>Feedback</h2>
              <button type="button" className="ghost" onClick={() => setOpen(false)}>Close</button>
            </div>
            <p className="muted small">What's useful, confusing, broken or missing? It goes straight to the site admin, with the page you're on.</p>
            {preview && <p className="muted small">You're viewing as a tester: anything you send here arrives as a test from you, on your Admin page. Testers' own messages arrive there under their names.</p>}
            <textarea rows={6} value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Anything goes" autoFocus />
            <div className="actions">
              <button type="button" className="primary" disabled={busy || !message.trim()} onClick={send}>Send</button>
            </div>
            {status && <p className="status">{status}</p>}
          </div>
        </div>
      )}
    </>
  );
}
