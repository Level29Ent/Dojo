import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BACK_EVENT, INFO_EVENT } from "./mobile-lifecycle";

export const CREDIT = "Created by Demonica Farr, Published by Level 29 Entertainment";

export function MobileInfoLink() {
  return (
    <footer className="mobile-info-footer">
      <button type="button" onClick={() => document.dispatchEvent(new Event(INFO_EVENT))}>
        PRIVACY POLICY &amp; SUPPORT
      </button>
      <a className="mobile-info-more-games" href="https://level29ent.com/beta" target="_blank" rel="noopener noreferrer">
        MORE LEVEL 29 GAMES ↗
      </a>
      <p>{CREDIT}</p>
    </footer>
  );
}

export function MobileInfoDialog() {
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const show = () => setOpen(true);
    document.addEventListener(INFO_EVENT, show);
    return () => document.removeEventListener(INFO_EVENT, show);
  }, []);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const back = (e: Event) => { e.preventDefault(); setOpen(false); };
    const key = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      if (e.key === "Escape") { e.preventDefault(); setOpen(false); }
      if (e.key === "Tab" && panelRef.current) {
        const items = [...panelRef.current.querySelectorAll<HTMLElement>("button, a[href]")];
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener(BACK_EVENT, back, true);
    window.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener(BACK_EVENT, back, true);
      window.removeEventListener("keydown", key, true);
      previous?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  return createPortal(
    <section ref={panelRef} className="mobile-info-dialog" role="dialog" aria-modal="true" aria-labelledby="mobile-info-title">
      <div className="mobile-info-content">
        <header>
          <h1 id="mobile-info-title">Privacy Policy &amp; Support</h1>
          <button ref={closeRef} type="button" onClick={() => setOpen(false)}>CLOSE</button>
        </header>
        <p>Effective December 27, 2026</p>
        <h2>Privacy Policy</h2>
        <p>Solo modes in Dojo of the Three Hands play fully offline and do not send your saved progress anywhere. Optional Online Duel and Global Leaderboard features use an internet connection. The game has no ads, analytics, tracking, user accounts, or in-app purchases.</p>
        <h2>Saved progress</h2>
        <p>Your offline fighter name, character, settings, and progress are stored only on this device in local app or browser storage. To delete local data, uninstall the app, clear the app's data in your device settings, or clear this site's data in your browser. Deleting saved data cannot be undone.</p>
        <h2>Online duels and leaderboard</h2>
<p>When you open Online Duel or the Global Leaderboard, the game connects to our multiplayer service hosted by Cloudflare. It sends your online callsign, a random identifier generated on your device, your character's appearance, and your moves so that matches can run in real time. Your opponent sees your callsign and character. After a ranked duel, your callsign, wins, losses, win streak, rating, and belt appear on the public Global Leaderboard. We use this information only to provide online play and rankings. We do not sell it or use it for advertising or tracking. Use a nickname rather than your real name. You can delete your leaderboard record with Delete online record in Online Duel, or contact us for help.</p>
<h2>Purchases</h2>
        <p>The mobile game is a one-time purchase through the Apple App Store or Google Play. The store processes the purchase under its own privacy policy. We do not receive your payment card details.</p>
        <h2>Children</h2>
        <p>We do not ask players, including children, for their real names or contact information. The optional online features use only the game information described above.</p>
        <h2>Support</h2>
        <p>For help with the game, privacy questions, or a problem with your purchase, contact <a href="mailto:admin@level29ent.com">admin@level29ent.com</a>. If you email us, we receive your email address and message and use them only to respond to your request. Contacting support requires an internet connection.</p>
        <p>{CREDIT}</p>
      </div>
    </section>,
    document.body
  );
}

export function OrientationNotice() {
  const [portrait, setPortrait] = useState(false);
  useEffect(() => {
    const update = () => {
      const mobile = document.documentElement.classList.contains("dojo-native") ||
        (typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches && Math.min(window.innerWidth, window.innerHeight) <= 900);
      setPortrait(mobile && window.innerHeight > window.innerWidth);
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);
  useEffect(() => {
    if (portrait) document.dispatchEvent(new Event("dojo:background"));
  }, [portrait]);
  if (!portrait) return null;
  return createPortal(
    <div className="orientation-notice" role="alertdialog" aria-modal="true" aria-label="Rotate your device">
      <div aria-hidden="true" className="orientation-phone">↻</div>
      <h1>Rotate your device</h1>
      <p>Dojo of the Three Hands is played in landscape mode.</p>
    </div>,
    document.body
  );
}
