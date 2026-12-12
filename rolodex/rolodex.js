(() => {
  window.Tally?.loadEmbeds();

  const cardsPerTurn = 72;
  const progress = document.querySelector('.rolodex-progress');
  const ring = progress.querySelector('.rolodex-dial-segments');
  const count = document.querySelector('#response-count');
  const label = document.querySelector('#response-count-label');
  const detail = document.querySelector('#response-count-detail');
  const form = document.querySelector('.rolodex-form');
  const segments = [];

  for (let index = 0; index < cardsPerTurn; index += 1) {
    const segment = document.createElement('span');
    segment.className = 'rolodex-segment';
    segment.style.setProperty('--angle', `${(index + .5) * 360 / cardsPerTurn}deg`);
    segment.style.setProperty('--segment-color', `hsl(291 36% ${48 + index * .47}%)`);
    segments.push(segment);
  }
  ring.append(...segments);

  const statsUrl = progress.dataset.statsUrl;
  if (!statsUrl) return;

  let requestPending = false;
  let lastTotal;

  function showCount(total) {
    if (total !== lastTotal) {
      const filled = total === 0 ? 0 : (total - 1) % cardsPerTurn + 1;
      for (const [index, segment] of segments.entries()) {
        segment.classList.toggle('is-filled', index < filled);
      }
      count.textContent = total.toLocaleString();
      label.textContent = total === 1 ? 'completed questionnaire' : 'completed questionnaires';
      lastTotal = total;
    }

    const turn = Math.max(1, Math.ceil(total / cardsPerTurn));
    detail.textContent = turn === 1
      ? 'Each card represents one response.'
      : `Turn ${turn.toLocaleString()} · ${cardsPerTurn} responses per turn`;
  }

  function refreshCount() {
    if (requestPending || document.visibilityState === 'hidden') return;

    requestPending = true;
    const script = document.createElement('script');
    const url = new URL(statsUrl);
    url.searchParams.set('format', 'jsonp');
    url.searchParams.set('refresh', Date.now());
    script.src = url.href;

    function finish() {
      window.clearTimeout(timeout);
      script.remove();
      delete window.receiveRolodexStats;
      requestPending = false;
    }

    function unavailable() {
      finish();
      detail.textContent = lastTotal === undefined ? 'Waiting for the live count' : 'Last confirmed count';
    }

    const timeout = window.setTimeout(unavailable, 8000);
    script.onerror = unavailable;
    window.receiveRolodexStats = (stats) => {
      if (!Number.isSafeInteger(stats?.total) || stats.total < 0
        || !(Math.abs(Date.now() - Date.parse(stats.updatedAt)) < 10 * 60 * 1000)) {
        unavailable();
        return;
      }
      finish();
      showCount(stats.total);
    };
    document.head.append(script);
  }

  detail.textContent = 'Checking the count…';
  refreshCount();
  window.setInterval(refreshCount, 60000);
  document.addEventListener('visibilitychange', refreshCount);
  window.addEventListener('message', (event) => {
    if (event.origin !== 'https://tally.so' || event.source !== form.contentWindow
      || typeof event.data !== 'string') return;

    try {
      const message = JSON.parse(event.data);
      if (message.event === 'Tally.FormSubmitted' && message.payload?.formId === 'laNRYk') {
        window.setTimeout(refreshCount, 2500);
      }
    } catch {
      // Ignore messages that aren't encoded as JSON.
    }
  });
})();
