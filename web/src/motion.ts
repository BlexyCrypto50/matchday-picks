// the site's motion layer. plain dom, no libraries, so it costs almost nothing to load.
//
// - [data-reveal]   rises into view once, the first time it scrolls on screen.
//                   style="--i: n" staggers it inside a group.
// - [data-scrub]    a paragraph whose words light up one by one as you scroll past it.
// - [data-tilt]     tilts a little towards the pointer (mouse and trackpad only).
// - [data-magnet]   leans towards the pointer while hovered (mouse and trackpad only).
// - [data-spot]     a soft light follows the pointer across the card.
// - .scroll-progress a thin line along the top that fills as you read down the page.
//
// everything is skipped when the visitor asks for reduced motion, and content is
// never hidden unless this script is running.

const reduce = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
const finePointer = () => window.matchMedia?.("(hover: hover) and (pointer: fine)").matches ?? false;

export function startMotion() {
  if (typeof window === "undefined" || reduce() || !("IntersectionObserver" in window)) return;
  const root = document.documentElement;
  root.classList.add("motion");

  // reveal on scroll
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          e.target.classList.add("is-in");
          io.unobserve(e.target);
        }
      }
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
  );
  const seen = new WeakSet<Element>();
  const all = <T extends Element>(scope: ParentNode, sel: string): T[] => {
    const found = Array.from(scope.querySelectorAll<T>(sel));
    if (scope instanceof Element && scope.matches(sel)) found.unshift(scope as unknown as T);
    return found;
  };
  const watch = (scope: ParentNode) => {
    all(scope, "[data-reveal]").forEach((el) => {
      if (seen.has(el)) return;
      seen.add(el);
      io.observe(el);
    });
    all<HTMLElement>(scope, "[data-tilt]").forEach(bindTilt);
    all<HTMLElement>(scope, "[data-magnet]").forEach(bindMagnet);
    all<HTMLElement>(scope, "[data-spot]").forEach(bindSpot);
  };
  watch(document);
  // react adds cards after the chain answers, so keep watching for new ones.
  new MutationObserver((muts) => {
    for (const m of muts) m.addedNodes.forEach((n) => n instanceof Element && watch(n));
  }).observe(document.body, { childList: true, subtree: true });

  // safety net: if anything is still hidden after a few seconds, show it.
  setTimeout(() => document.querySelectorAll("[data-reveal]:not(.is-in)").forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.top < window.innerHeight) el.classList.add("is-in");
  }), 2500);

  // scroll-driven bits, batched into one frame
  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const max = root.scrollHeight - window.innerHeight;
      root.style.setProperty("--scroll", String(max > 0 ? window.scrollY / max : 0));
      root.style.setProperty("--y", String(window.scrollY));
      scrub();
      navState();
    });
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });
  onScroll();
}

// words light up as the paragraph moves through the middle of the screen
function scrub() {
  document.querySelectorAll<HTMLElement>("[data-scrub]").forEach((el) => {
    const r = el.getBoundingClientRect();
    const vh = window.innerHeight;
    if (r.bottom < 0 || r.top > vh) return;
    const p = Math.min(1, Math.max(0, (vh * 0.85 - r.top) / (r.height + vh * 0.35)));
    const words = el.querySelectorAll(".w");
    const lit = Math.round(p * words.length);
    words.forEach((w, i) => w.classList.toggle("lit", i < lit));
  });
}

// the floating nav tucks away while you read down, and comes back when you scroll up
let lastY = 0;
function navState() {
  const nav = document.querySelector(".nav");
  if (!nav) return;
  const y = window.scrollY;
  nav.classList.toggle("is-scrolled", y > 24);
  nav.classList.toggle("is-hidden", y > 480 && y > lastY + 4);
  if (y < lastY - 4 || y <= 480) nav.classList.remove("is-hidden");
  lastY = y;
}

const bound = new WeakSet<HTMLElement>();

function bindTilt(el: HTMLElement) {
  if (bound.has(el) || !finePointer()) return;
  bound.add(el);
  const max = Number(el.dataset.tilt) || 6;
  el.addEventListener("pointermove", (e) => {
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty("--rx", `${(-y * max).toFixed(2)}deg`);
    el.style.setProperty("--ry", `${(x * max).toFixed(2)}deg`);
  });
  el.addEventListener("pointerleave", () => {
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  });
}

function bindMagnet(el: HTMLElement) {
  if (bound.has(el) || !finePointer()) return;
  bound.add(el);
  el.addEventListener("pointermove", (e) => {
    const r = el.getBoundingClientRect();
    const x = e.clientX - (r.left + r.width / 2);
    const y = e.clientY - (r.top + r.height / 2);
    el.style.setProperty("--mx", `${(x * 0.18).toFixed(1)}px`);
    el.style.setProperty("--my", `${(y * 0.28).toFixed(1)}px`);
  });
  el.addEventListener("pointerleave", () => {
    el.style.setProperty("--mx", "0px");
    el.style.setProperty("--my", "0px");
  });
}

function bindSpot(el: HTMLElement) {
  if (bound.has(el) || !finePointer()) return;
  bound.add(el);
  el.addEventListener("pointermove", (e) => {
    const r = el.getBoundingClientRect();
    el.style.setProperty("--sx", `${e.clientX - r.left}px`);
    el.style.setProperty("--sy", `${e.clientY - r.top}px`);
  });
}

// a little burst of pitch-green confetti from a point, for a saved pick
export function burst(x: number, y: number) {
  if (reduce()) return;
  const colors = ["#1f9d55", "#7fd8a2", "#111110", "#f6c445"];
  for (let i = 0; i < 18; i++) {
    const d = document.createElement("i");
    d.className = "spark";
    const a = (Math.PI * 2 * i) / 18 + Math.random() * 0.4;
    const dist = 40 + Math.random() * 50;
    d.style.left = `${x}px`;
    d.style.top = `${y}px`;
    d.style.background = colors[i % colors.length];
    d.style.setProperty("--dx", `${Math.cos(a) * dist}px`);
    d.style.setProperty("--dy", `${Math.sin(a) * dist - 20}px`);
    d.style.setProperty("--rot", `${Math.random() * 360}deg`);
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 900);
  }
}
