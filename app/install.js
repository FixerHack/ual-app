// Застосунок працює ЛИШЕ встановленим (з головного екрана). У звичайному браузері — тільки екран «Встанови застосунок».
// Це не захист даних (сервер однаково перевіряє вхід), а правило користування: апка, не сайт.
// Локально (localhost) — без бар'єра, щоб можна було розробляти.
const Install = (() => {
  const ua = navigator.userAgent;
  const standalone = () => matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: fullscreen)").matches
    || navigator.standalone === true || document.referrer.indexOf("android-app://") === 0;
  const dev = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !/[?&]gate\b/.test(location.search);   // ?gate — перевірити бар'єр локально
  const ios = !/Android/.test(ua) && (/iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
  const android = /Android/.test(ua);
  // вбудовані браузери (Instagram, Telegram, Facebook…) встановлювати не вміють
  const inApp = /Instagram|FBAN|FBAV|FB_IAB|Telegram|Line\/|MicroMessenger|TikTok|Snapchat|Twitter/i.test(ua) || (android && /; wv\)/.test(ua));
  const iosOther = ios && /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  let deferred = null, done = false, onChange = () => {};
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; onChange(); });
  window.addEventListener("appinstalled", () => { done = true; deferred = null; onChange(); });
  async function prompt() {
    if (!deferred) return false;
    deferred.prompt();
    const r = await deferred.userChoice.catch(() => null);
    deferred = null;
    if (r && r.outcome === "accepted") done = true;
    onChange();
    return done;
  }
  return {
    get must() { return !dev && !standalone(); },
    get canPrompt() { return !!deferred; }, get done() { return done; },
    ios, android, inApp, iosOther, prompt, watch(f) { onChange = f; },
  };
})();
