// Підказка «Встанови застосунок»: показується, коли сторінку відкрито в браузері, а не з головного екрана.
// Android/Chrome — кнопка «Встановити» (подія beforeinstallprompt), iPhone — коротка інструкція.
// «Пізніше» ховає підказку на 3 дні (ключ «ualapp-install-later», лише префікс ualapp-).
(() => {
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  if (standalone) return;
  const KEY = "ualapp-install-later";
  const later = () => { try { return Date.now() - Number(localStorage.getItem(KEY) || 0) < 3 * 864e5; } catch (e) { return false; } };
  const ios = !/Android/.test(navigator.userAgent) && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
  const iosSafari = ios && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(navigator.userAgent);
  let deferred = null, shown = false;

  function show() {
    if (shown || later()) return;
    if (!deferred && !ios) return;
    shown = true;
    const el = document.createElement("div");
    el.className = "install-sheet";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", "Встановити застосунок");
    el.innerHTML = `<div class="install-card">
      <img src="icons/icon-192.png" alt="" width="56" height="56">
      <div class="install-text"><b>Встанови застосунок УАЛ</b>
        ${deferred ? `<small>Відкриватиметься з головного екрана, як звичайна апка — швидше й без браузера.</small>`
          : iosSafari ? `<small>Натисни <span class="ios-share" aria-label="Поділитися">⬆︎</span> «Поділитися» внизу екрана, далі — «На початковий екран».</small>`
          : `<small>Відкрий цю сторінку в Safari, натисни «Поділитися» → «На початковий екран».</small>`}
      </div>
      <div class="install-btns">
        ${deferred ? `<button class="btn" type="button" data-a="go">Встановити</button>` : ""}
        <button class="btn ghost" type="button" data-a="later">${deferred ? "Пізніше" : "Зрозуміло"}</button>
      </div></div>`;
    document.body.appendChild(el);
    el.addEventListener("click", async (e) => {
      const a = e.target.closest("[data-a]");
      if (!a) return;
      if (a.dataset.a === "go" && deferred) {
        deferred.prompt();
        const r = await deferred.userChoice.catch(() => null);
        deferred = null;
        if (r && r.outcome === "accepted") return el.remove();
      }
      try { localStorage.setItem(KEY, String(Date.now())); } catch (err) {}
      el.remove();
    });
  }
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; show(); });
  window.addEventListener("appinstalled", () => { document.querySelector(".install-sheet")?.remove(); });
  if (ios) setTimeout(show, 1200);
})();
