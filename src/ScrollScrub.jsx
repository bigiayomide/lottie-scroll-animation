import { useEffect, useRef, useState } from "react";
import lottie from "lottie-web";

/*
  ScrollScrub.jsx

  Responsibilities
  - Load a local Lottie JSON asset
  - Size a scrollable section so vertical scroll maps linearly to frames
  - Keep the animation visually pinned (fixed) while the section provides scroll space
  - Drive the Lottie animation using lottie-web's goToAndStop(frame, true)

  Dev ergonomics
  - Minimal dev overlay with frame/progress information when running in dev
  - Conditional debug logging

  Notes
  - Kept the pixels-per-frame safety heuristic to avoid extremely fast scrubbing on short pages
  - Effects are intentionally narrow in responsibility and cleaned up on unmount
*/

const FRAMES_PER_VH = 15;
const MIN_VIEWPORTS = 3;
const MIN_PIXELS_PER_FRAME = 6;
const PIXELS_PER_FRAME_FALLBACK = 12;
const isDev =
  typeof import.meta !== "undefined" &&
  Boolean(import.meta.env && import.meta.env.DEV);

// Calculate progress based on scroll position relative to the section
function getSectionProgress(sectionEl) {
  const totalScrollable = Math.max(
    sectionEl.offsetHeight - window.innerHeight,
    0
  );
  const pageY = window.pageYOffset || document.documentElement.scrollTop;
  const sectionTop = sectionEl.offsetTop;
  const scrolledInSection = Math.min(
    Math.max(pageY - sectionTop, 0),
    totalScrollable
  );
  return totalScrollable > 0 ? scrolledInSection / totalScrollable : 0;
}

export default function ScrollScrub() {
  const sectionRef = useRef(null);
  const lottieContainerRef = useRef(null);
  const animRef = useRef(null);
  const [totalFrames, setTotalFrames] = useState(0);
  const [animationData, setAnimationData] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [devInfo, setDevInfo] = useState({ frame: 0, progress: 0 });

  // When animation data is ready we set the required scroll height (in vh)
  useEffect(() => {
    if (!sectionRef.current) return;
    if (totalFrames <= 0) return;

    const viewports = Math.max(
      Math.ceil(totalFrames / FRAMES_PER_VH),
      MIN_VIEWPORTS
    );
    const cssHeight = `${viewports * 100}vh`;
    sectionRef.current.style.height = cssHeight;
    sectionRef.current.style.minHeight = `${viewports * window.innerHeight}px`;

    // pixels/frame safety check
    const totalPixelScrollable = Math.max(
      sectionRef.current.offsetHeight - window.innerHeight,
      0
    );
    const pixelsPerFrame =
      totalFrames > 0 ? totalPixelScrollable / totalFrames : 0;
    if (pixelsPerFrame < MIN_PIXELS_PER_FRAME) {
      const desiredScrollHeight = Math.max(
        totalFrames * PIXELS_PER_FRAME_FALLBACK + window.innerHeight,
        window.innerHeight * MIN_VIEWPORTS
      );
      sectionRef.current.style.height = `${desiredScrollHeight}px`;
      sectionRef.current.style.minHeight = `${desiredScrollHeight}px`;
      if (isDev)
        console.log(
          `[ScrollScrub] increased pixel height to ${desiredScrollHeight}px to give ~${PIXELS_PER_FRAME_FALLBACK}px/frame (was ${pixelsPerFrame.toFixed(
            2
          )}px/frame)`
        );
    }

    if (isDev)
      console.log("[ScrollScrub] set section height:", cssHeight, {
        totalFrames,
        viewports,
        windowInnerHeight: window.innerHeight,
        offsetTop: sectionRef.current.offsetTop,
        computedOffsetHeight: sectionRef.current.offsetHeight,
        documentBodyScrollHeight: document.body.scrollHeight,
      });
  }, [totalFrames]);

  // Preload Lottie JSON on mount and set totalFrames from JSON 'op' if present
  useEffect(() => {
    let cancelled = false;
    (async function load() {
      try {
        const res = await fetch("/3D-psps.json");
        if (!res.ok) throw new Error(`fetch failed ${res.status}`);
        const json = await res.json();
        if (cancelled) return;
        // Validate the JSON looks like a Lottie object
        const looksLikeLottie =
          json &&
          typeof json === "object" &&
          (Array.isArray(json.layers) ||
            typeof json.op === "number" ||
            typeof json.v === "string");
        if (!looksLikeLottie) {
          console.error(
            "[ScrollScrub] fetched JSON does not look like a Lottie animation",
            json
          );
          setLoadError("Invalid Lottie JSON");
          return;
        }
        // keep parsed JSON for lottie-web
        setAnimationData(json);
        if (typeof json.op === "number") {
          const ip = typeof json.ip === "number" ? json.ip : 0;
          const rawFrames = Math.max(1, Math.round(json.op - ip));
          setTotalFrames(rawFrames);
          console.log(
            "[ScrollScrub] frames from JSON op/ip=",
            json.op,
            ip,
            "=>",
            rawFrames
          );
          // Trigger a scroll event so if the page is already scrolled the player syncs to the end
          requestAnimationFrame(() =>
            window.dispatchEvent(new Event("scroll"))
          );
        }
      } catch (err) {
        if (isDev) console.error("[ScrollScrub] preload JSON failed:", err);
        setLoadError(err && err.message ? String(err.message) : String(err));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Revoke blob URL on unmount to avoid leaking memory
  useEffect(() => {
    return () => {
      // destroy lottie instance if present
      try {
        if (animRef.current && typeof animRef.current.destroy === "function") {
          animRef.current.destroy();
          animRef.current = null;
        }
      } catch (e) {
        if (isDev) console.warn("[ScrollScrub] destroy failed", e);
      }
    };
  }, []);

  // Global handlers to capture more info about the uncaught promise error
  useEffect(() => {
    const onRejection = (ev) => {
      console.error("[ScrollScrub] unhandledrejection:", ev.reason, ev);
    };
    const onError = (ev) => {
      console.error(
        "[ScrollScrub] window error:",
        ev.message,
        ev.error,
        ev.filename,
        ev.lineno,
        ev.colno
      );
    };
    window.addEventListener("unhandledrejection", onRejection);
    window.addEventListener("error", onError);
    return () => {
      window.removeEventListener("unhandledrejection", onRejection);
      window.removeEventListener("error", onError);
    };
  }, []);

  // Sync the Lottie player to scroll progress
  useEffect(() => {
    if (!sectionRef.current) return;

    let rafId = null;

    const sync = () => {
      if (!sectionRef.current) return;
      const progress = getSectionProgress(sectionRef.current);
      let clamped = Math.min(Math.max(progress, 0), 1);
      const pageY = window.pageYOffset || document.documentElement.scrollTop;
      const nearBottom =
        pageY + window.innerHeight >= document.body.scrollHeight - 2;
      if (nearBottom || clamped > 0.9995) clamped = 1;

      if (totalFrames > 0) {
        const frame = Math.round(clamped * (totalFrames - 1));
        try {
          if (
            animRef.current &&
            typeof animRef.current.goToAndStop === "function"
          ) {
            animRef.current.goToAndStop(frame, true);
          }
          if (isDev && clamped === 1)
            console.debug(
              "[ScrollScrub] forced final frame due to near-bottom scroll"
            );
        } catch (e) {
          if (isDev) console.warn("[ScrollScrub] goToAndStop error:", e);
        }
        if (isDev) setDevInfo({ frame, progress: clamped });
        if (isDev)
          console.debug(
            "[ScrollScrub] progress=",
            clamped.toFixed(3),
            "frame=",
            frame
          );
      }
    };

    const onScroll = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(sync);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    // run once to ensure initial frame
    sync();

    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [totalFrames]);

  // Instantiate lottie-web animation when animationData becomes available
  // Instantiate lottie when animationData or totalFrames are available
  useEffect(() => {
    if (!animationData || !lottieContainerRef.current) return;
    try {
      // destroy previous instance if any (stop -> destroy -> clear container)
      if (animRef.current) {
        try {
          try {
            if (typeof animRef.current.stop === "function")
              animRef.current.stop();
          } catch (innerErr) {
            if (isDev)
              console.warn("[ScrollScrub] previous anim stop failed", innerErr);
          }
          animRef.current.destroy();
        } catch (e) {
          if (isDev)
            console.warn("[ScrollScrub] destroy previous anim failed", e);
        }
        animRef.current = null;
        try {
          if (lottieContainerRef.current)
            lottieContainerRef.current.innerHTML = "";
        } catch (innerErr) {
          if (isDev)
            console.warn("[ScrollScrub] clear container failed", innerErr);
        }
      }
      animRef.current = lottie.loadAnimation({
        container: lottieContainerRef.current,
        renderer: "svg",
        loop: false,
        autoplay: false,
        animationData: animationData,
      });
      // set first frame
      if (
        animRef.current &&
        typeof animRef.current.goToAndStop === "function"
      ) {
        animRef.current.goToAndStop(0, true);
      }
      // if totalFrames wasn't set from JSON, pick it up from anim instance
      if (
        totalFrames <= 0 &&
        animRef.current &&
        typeof animRef.current.totalFrames === "number"
      ) {
        setTotalFrames(Math.round(animRef.current.totalFrames || 0));
      }
    } catch (err) {
      console.warn("[ScrollScrub] lottie.loadAnimation failed:", err);
    }
  }, [animationData, totalFrames]);

  return (
    <div className="scroll-container" ref={sectionRef}>
      {/* Fixed player sits on top while the section provides scroll height */}
      <div className="sticky-container">
        {/* lottie-web container */}
        <div ref={lottieContainerRef} style={{ position: "fixed", inset: 0 }} />
      </div>
      {loadError ? (
        <div className="lottie-error" style={{ padding: 20, color: "crimson" }}>
          Error loading animation: {String(loadError)}
        </div>
      ) : null}
    </div>
  );
}
