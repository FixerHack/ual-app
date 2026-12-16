// Адреси ТЕСТОВОГО бекенду. ⚠️ Не робочого сайту ual-infodb!
// Порожньо — демо-режим: усе працює в браузері на вигаданих даних (для локальної перевірки).
const UALAPP_CONFIG = {
  api: "https://script.google.com/macros/s/AKfycbyPNnYqHOjSlnq82PPJPcC6GhDtfARhtM4bVhqOs3gdVP3QjRbci2IivXXooVaWCS0h/exec",    // тестовий Apps Script: https://script.google.com/macros/s/…/exec
  edge: "https://ual-app-edge.ual-lviv.workers.dev",   // тестовий Worker: https://ual-app-edge.….workers.dev
  site: "https://fixerhack.github.io/ual-infodb/",
  vapid: "BOWfnMb0uapGK2D431hbyYJ_JohI-fTOjK0J1VtHvVBT0yGFpZN_qGy_xSsBCsdUXUhDtn9Zh7qFiar5ZEGaYQQ",   // публічний ключ push-сповіщень тестового Worker'а (приватний — лише в його секретах)      // робочий сайт — лише ЧИТАЄМО звідти тексти сторінок (теорія), нічого не пишемо
};
