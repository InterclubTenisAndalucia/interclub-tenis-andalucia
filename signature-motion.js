/* Native, dependency-free motion for semantic state changes. Browser only. */
(function (global) {
  'use strict';
  function create() {
    const preference = global.matchMedia('(prefers-reduced-motion: reduce)');
    const last = new WeakMap();
    const active = new Map();
    let destroyed = false;
    const limit = 12;
    const observer = new MutationObserver(() => {
      for (const el of active.keys()) if (!el.isConnected) cancel(el);
    });
    observer.observe(document.documentElement, {childList:true, subtree:true});
    function cancel(el) {
      const animation = active.get(el);
      if (animation) { active.delete(el); animation.cancel(); }
    }
    function cancelAll() { for (const el of [...active.keys()]) cancel(el); }
    function onVisibility() { if (document.hidden) cancelAll(); }
    function onPreference() { if (preference.matches) cancelAll(); }
    document.addEventListener('visibilitychange', onVisibility);
    preference.addEventListener('change', onPreference);
    function animate(el, eventId, keyframes, options = {}) {
      if (destroyed || !(el instanceof Element) || !el.isConnected || eventId == null) return false;
      if (last.get(el) === eventId) return false;
      last.set(el, eventId); // A skipped semantic event is still consumed.
      cancel(el);
      if (preference.matches || document.hidden || !el.getClientRects().length || typeof el.animate !== 'function') return false;
      const rect = el.getBoundingClientRect();
      if (rect.bottom <= 0 || rect.right <= 0 || rect.top >= global.innerHeight || rect.left >= global.innerWidth) return false;
      const duration = Number(options.duration ?? 240);
      if (!Number.isFinite(duration) || duration <= 0 || duration > 1500) return false;
      if (active.size >= limit) return false;
      let animation;
      try { animation = el.animate(keyframes, {duration, easing: options.easing ?? 'cubic-bezier(.2,.8,.2,1)', iterations: 1, fill: 'none'}); }
      catch (_) { return false; }
      active.set(el, animation);
      const cleanup = () => { if (active.get(el) === animation) active.delete(el); };
      animation.finished.then(cleanup, cleanup);
      return true;
    }
    function destroy() {
      if (destroyed) return;
      destroyed = true;
      observer.disconnect();
      cancelAll();
      document.removeEventListener('visibilitychange', onVisibility);
      preference.removeEventListener('change', onPreference);
    }
    return Object.freeze({animate, cancel, cancelAll, destroy, get activeCount() {return active.size;}});
  }
  global.SignatureMotion = Object.freeze({create});
})(window);
