/* Movimiento inspirado en la identidad azulejo; respeta prefers-reduced-motion. */
(() => {
  "use strict";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  const navigation = document.getElementById("site-navigation");
  const scrollProgress = document.getElementById("scroll-progress");
  const backToTop = document.getElementById("back-to-top");
  const siteHeader = document.querySelector(".site-header");
  const hero = document.querySelector(".hero");
  let scrollQueued = false;

  function updateScrollUI() {
    const scrollable = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
    const progress = Math.min(window.scrollY / scrollable, 1);
    if (scrollProgress) scrollProgress.style.transform = "scaleX(" + progress + ")";
    if (backToTop) {
      backToTop.hidden = window.scrollY < 650;
      backToTop.style.setProperty("--progress", Math.round(progress * 100));
    }
    if (siteHeader) siteHeader.classList.toggle("is-scrolled", window.scrollY > 28);
    if (hero && finePointer.matches && !reduceMotion.matches && !document.hidden && window.scrollY < window.innerHeight * 1.2) {
      hero.style.setProperty("--sy", Math.min(Math.round(window.scrollY * .07), 60) + "px");
    }
  }

  window.addEventListener("scroll", () => {
    if (scrollQueued || document.hidden) return;
    scrollQueued = true;
    window.requestAnimationFrame(() => {
      updateScrollUI();
      scrollQueued = false;
    });
  }, { passive: true });
  window.addEventListener("resize", updateScrollUI, { passive: true });
  updateScrollUI();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) updateScrollUI(); });

  if ("IntersectionObserver" in window && navigation) {
    const navLinks = Array.from(navigation.querySelectorAll("a[href^='#']"));
    const sections = navLinks.map((link) => document.querySelector(link.getAttribute("href"))).filter(Boolean);
    const observer = new IntersectionObserver((entries) => {
      const active = entries.filter((entry) => entry.isIntersecting).pop();
      if (!active) return;
      navLinks.forEach((link) => {
        if (link.getAttribute("href") === "#" + active.target.id) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      });
    }, { rootMargin: "-28% 0px -60% 0px", threshold: 0 });
    sections.forEach((section) => observer.observe(section));
  }

  const ribbon = document.querySelector(".ribbon");
  const ribbonToggle = document.getElementById("ribbon-toggle");
  if (ribbon && ribbonToggle) {
    ribbonToggle.addEventListener("click", () => {
      const paused = ribbon.classList.toggle("is-paused");
      ribbonToggle.setAttribute("aria-pressed", String(paused));
      ribbonToggle.setAttribute("aria-label", paused ? "Reanudar la cinta animada" : "Pausar la cinta animada");
      ribbonToggle.textContent = paused ? "▶" : "❚❚";
    });
  }

  // Pause decorative motion outside the viewport or while the page is hidden.
  const motionRoots = Array.from(document.querySelectorAll(".hero,.ribbon,.identity"));
  if ("IntersectionObserver" in window) {
    const visible = new Set();
    const sync = () => { for (const root of motionRoots) root.classList.toggle("signature-motion-paused", document.hidden || !visible.has(root) || reduceMotion.matches); };
    const observer = new IntersectionObserver(entries => { for (const entry of entries) { if (entry.isIntersecting) visible.add(entry.target); else visible.delete(entry.target); } sync(); });
    motionRoots.forEach(root => observer.observe(root));
    document.addEventListener("visibilitychange", sync);
    reduceMotion.addEventListener("change", sync);
    sync();
  }
  const counted = new WeakSet();
  let counterObserver = null;
  const counterValue = (element) => {
    const target = Number(element.dataset.countTo);
    const pad = Math.max(0, Number(element.dataset.pad || 0));
    return String(Number.isFinite(target) ? target : 0).padStart(pad, "0");
  };

  function countUp(element) {
    if (counted.has(element)) return;
    counted.add(element);
    const target = Number(element.dataset.countTo);
    if (!Number.isFinite(target)) return;
    if (reduceMotion.matches) {
      element.textContent = counterValue(element);
      return;
    }
    const duration = Math.max(350, Number(element.dataset.countDuration || 1000));
    const start = performance.now();
    const pad = Math.max(0, Number(element.dataset.pad || 0));
    const tick = (now) => {
      if (reduceMotion.matches || document.hidden) { element.textContent = counterValue(element); return; }
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const value = String(Math.round(target * eased)).padStart(pad, "0");
      if (element.textContent !== value) element.textContent = value;
      if (progress < 1) window.requestAnimationFrame(tick);
      else element.textContent = counterValue(element);
    };
    window.requestAnimationFrame(tick);
  }

  function scanCounters(scope) {
    (scope || document).querySelectorAll("[data-count-to]").forEach((element) => {
      if (counted.has(element)) return;
      if (reduceMotion.matches || !counterObserver) countUp(element);
      else {
        const pad = Math.max(0, Number(element.dataset.pad || 0));
        element.textContent = String(0).padStart(pad, "0");
        counterObserver.observe(element);
      }
    });
  }

  if ("IntersectionObserver" in window) {
    counterObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          counterObserver.unobserve(entry.target);
          countUp(entry.target);
        }
      });
    }, { threshold: .55 });
  }
  scanCounters(document);

  const stats = document.getElementById("sample-stats");
  if (stats && "MutationObserver" in window) {
    let queued = false;
    new MutationObserver(() => {
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(() => {
        queued = false;
        scanCounters(stats);
      });
    }).observe(stats, { childList: true });
  }

  if (reduceMotion.matches) return;

  if (finePointer.matches) {
    const heroCard = document.querySelector(".hero-card");
    const matchesSection = document.querySelector(".matches-section");

    if (hero) {
      let queued = false;
      let x = .5;
      let y = .5;
      hero.addEventListener("pointermove", (event) => {
        const rect = hero.getBoundingClientRect();
        x = (event.clientX - rect.left) / rect.width;
        y = (event.clientY - rect.top) / rect.height;
        if (queued || reduceMotion.matches) return;
        queued = true;
        window.requestAnimationFrame(() => {
          queued = false;
          if (reduceMotion.matches) return;
          hero.style.setProperty("--gx", (x * 100).toFixed(1) + "%");
          hero.style.setProperty("--gy", (y * 100).toFixed(1) + "%");
          hero.style.setProperty("--hx", ((x - .5) * -16).toFixed(1) + "px");
          hero.style.setProperty("--hy", ((y - .5) * -12).toFixed(1) + "px");
        });
      }, { passive: true });
      hero.addEventListener("pointerleave", () => {
        hero.style.setProperty("--hx", "0px");
        hero.style.setProperty("--hy", "0px");
        hero.style.setProperty("--gx", "72%");
        hero.style.setProperty("--gy", "28%");
      });
    }

    if (heroCard) {
      heroCard.addEventListener("pointerenter", () => heroCard.classList.add("is-tilting"));
      heroCard.addEventListener("pointermove", (event) => {
        const rect = heroCard.getBoundingClientRect();
        const x = (event.clientX - rect.left) / rect.width - .5;
        const y = (event.clientY - rect.top) / rect.height - .5;
        heroCard.style.setProperty("--ry", (x * 9).toFixed(2) + "deg");
        heroCard.style.setProperty("--rx", (-y * 9).toFixed(2) + "deg");
        heroCard.style.setProperty("--gx", ((x + .5) * 100).toFixed(1) + "%");
        heroCard.style.setProperty("--gy", ((y + .5) * 100).toFixed(1) + "%");
      }, { passive: true });
      heroCard.addEventListener("pointerleave", () => {
        heroCard.classList.remove("is-tilting");
        heroCard.style.setProperty("--rx", "0deg");
        heroCard.style.setProperty("--ry", "0deg");
      });
    }

    if (matchesSection) {
      matchesSection.addEventListener("pointermove", (event) => {
        const rect = matchesSection.getBoundingClientRect();
        matchesSection.style.setProperty("--sx", ((event.clientX - rect.left) / rect.width * 100).toFixed(1) + "%");
        matchesSection.style.setProperty("--sy", ((event.clientY - rect.top) / rect.height * 100).toFixed(1) + "%");
      }, { passive: true });
    }

    document.querySelectorAll(".button, .nav-action, .back-to-top").forEach((element) => {
      element.addEventListener("pointermove", (event) => {
        const rect = element.getBoundingClientRect();
        const x = (event.clientX - rect.left) / rect.width - .5;
        const y = (event.clientY - rect.top) / rect.height - .5;
        element.style.setProperty("--mag-x", (x * 6).toFixed(1) + "px");
        element.style.setProperty("--mag-y", (y * 6).toFixed(1) + "px");
      }, { passive: true });
      element.addEventListener("pointerleave", () => {
        element.style.setProperty("--mag-x", "0px");
        element.style.setProperty("--mag-y", "0px");
      });
    });
  }
  // Microinteracciones precisas para controles: feedback al pulsar y foco visible.
  // El feedback solo se anima con puntero; la navegación por teclado permanece instantánea.
  const polishStyle = document.createElement("style");
  polishStyle.dataset.interclubMotionPolish = "true";
  polishStyle.textContent = `
    @media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
      .button, .nav-action, .back-to-top, #site-navigation a {
        transition: transform 140ms cubic-bezier(.23, 1, .32, 1), box-shadow 180ms cubic-bezier(.23, 1, .32, 1);
      }
      .button:hover, .nav-action:hover, .back-to-top:hover, #site-navigation a:hover {
        transform: translateY(-1px);
      }
    }
    .button:focus-visible, .nav-action:focus-visible, .back-to-top:focus-visible, #site-navigation a:focus-visible {
      outline: 3px solid currentColor;
      outline-offset: 3px;
    }
  `;
  if (!document.querySelector("style[data-interclub-motion-polish]")) document.head.appendChild(polishStyle);

  document.querySelectorAll(".button, .nav-action, .back-to-top, #site-navigation a").forEach((element) => {
    element.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "mouse" && !reduceMotion.matches) {
        element.style.transition = "transform 120ms cubic-bezier(.23, 1, .32, 1)";
        element.style.transform = "scale(.98)";
      }
    });
    const release = () => {
      element.style.removeProperty("transform");
      element.style.removeProperty("transition");
    };
    element.addEventListener("pointerup", release);
    element.addEventListener("pointercancel", release);
    element.addEventListener("pointerleave", release);
  });

})();
