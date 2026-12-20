/**
 * "Saved on this device", and how to keep it that way.
 *
 * Saved courses live in this browser only (see savedCourses.js), so the screen
 * says so plainly rather than letting someone discover it on a new phone.
 *
 * iPhone Safari deletes a website's saved data after 7 days without a visit --
 * unless the site has been added to the Home Screen, which makes it an app as
 * far as the phone is concerned. So until it has been, this also says how:
 *
 *   - Already opened from the Home Screen: nothing to add.
 *   - Chrome and Android: the browser fires `beforeinstallprompt`, and keeping
 *     that event lets a button of ours open the browser's own install prompt.
 *     It can fire before this component exists, which is why it is caught at
 *     the top of the module rather than inside the component.
 *   - iPhone and iPad: there is no such event. Apple only allows it through the
 *     Share menu, so the note gives the steps.
 */
import { useEffect, useState } from "react";

let deferredPrompt = null;
const listeners = new Set();

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault(); // keep it for our button instead of the browser's mini-bar
    deferredPrompt = event;
    listeners.forEach((notify) => notify());
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    listeners.forEach((notify) => notify());
  });
}

function isStandalone() {
  return (
    window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true
  );
}

function isApple() {
  const ua = window.navigator.userAgent;
  // iPadOS reports itself as a Mac, so a Mac with a touch screen is an iPad.
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

export default function DeviceNote() {
  const [canPrompt, setCanPrompt] = useState(deferredPrompt !== null);

  // Subscribe while on screen, unsubscribe on the way out: the cleanup function
  // useEffect returns is how a component stops listening when it goes away.
  useEffect(() => {
    const notify = () => setCanPrompt(deferredPrompt !== null);
    listeners.add(notify);
    return () => listeners.delete(notify);
  }, []);

  async function install() {
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null; // a prompt can only be shown once
    setCanPrompt(false);
  }

  const standalone = isStandalone();

  return (
    <aside className="device-note">
      <p className="device-note__head">Saved on this device</p>
      <p className="device-note__body">
        Your courses stay in this browser on this phone. They don&rsquo;t sync
        anywhere, and clearing your browser data removes them.
      </p>
      {!standalone &&
        (canPrompt ? (
          <button className="link-button device-note__action" type="button" onClick={install}>
            Add to Home Screen
          </button>
        ) : isApple() ? (
          <p className="device-note__body">
            On iPhone, Safari clears them after 7 days without a visit. To keep
            them, tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>,
            and open the app from there.
          </p>
        ) : (
          <p className="device-note__body">
            To keep it handy, add this page to your Home Screen from your
            browser&rsquo;s menu.
          </p>
        ))}
    </aside>
  );
}
