(() => {
  const cardsPerTurn = 72;
  const ring = document.querySelector('.rolodex-dial-segments');
  const count = document.querySelector('#response-count');
  const label = document.querySelector('#response-count-label');
  const detail = document.querySelector('#response-count-detail');
  const form = document.querySelector('.rolodex-form');
  const submit = form.querySelector('button[type="submit"]');
  const status = document.querySelector('#rolodex-form-status');
  const thanks = document.querySelector('#rolodex-thanks');
  const segments = [];

  for (let index = 0; index < cardsPerTurn; index += 1) {
    const segment = document.createElement('span');
    segment.className = 'rolodex-segment';
    segment.style.setProperty('--angle', `${(index + .5) * 360 / cardsPerTurn}deg`);
    segment.style.setProperty('--segment-color', `hsl(291 36% ${48 + index * .47}%)`);
    segments.push(segment);
  }
  ring.append(...segments);

  const apiUrl = form.dataset.apiUrl;
  const reads = new Map();
  let readId = 0;
  let refreshing = false;
  let sending = false;
  let lastTotal;
  let submissionId;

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

  // Apps Script serves cross-origin reads via a fixed JSONP callback. Only the public
  // count and an opaque submission receipt are returned through this channel.
  window.receiveRolodexStats = (result) => reads.get(result?.request)?.(result);

  function readStats(receipt) {
    return new Promise((resolve, reject) => {
      const request = String(++readId);
      const script = document.createElement('script');
      const url = new URL(apiUrl);
      url.searchParams.set('format', 'jsonp');
      url.searchParams.set('request', request);
      url.searchParams.set('refresh', Date.now());
      if (receipt) url.searchParams.set('receipt', receipt);
      script.src = url.href;

      function finish(result) {
        window.clearTimeout(timeout);
        reads.delete(request);
        script.remove();
        if (Number.isSafeInteger(result?.total) && result.total >= 0) {
          resolve(result);
        } else {
          reject(new Error('Rolodex is unavailable'));
        }
      }

      const timeout = window.setTimeout(() => finish(), 6000);
      script.onerror = () => finish();
      reads.set(request, finish);
      document.head.append(script);
    });
  }

  async function refreshCount() {
    if (refreshing || sending || document.visibilityState === 'hidden') return;
    refreshing = true;
    try {
      const result = await readStats();
      if (!sending) {
        showCount(result.total);
        submit.disabled = false;
        if (status.dataset.connection === 'unavailable') {
          status.textContent = '';
          delete status.dataset.connection;
        }
      }
    } catch {
      if (!sending) {
        detail.textContent = lastTotal === undefined ? 'Waiting for the live count' : 'Last confirmed count';
        if (lastTotal === undefined) {
          status.dataset.connection = 'unavailable';
          status.textContent = 'The questionnaire is temporarily unavailable. Please try again shortly.';
        }
      }
    } finally {
      refreshing = false;
    }
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!apiUrl || sending || submit.disabled) return;

    const fields = new FormData(form);
    const companyWebsite = String(fields.get('companyWebsite') ?? '');
    fields.delete('companyWebsite');
    const answers = Object.fromEntries([...fields].map(([field, value]) => [field, String(value).trim()]));
    if (answers.age) answers.age = String(Number(answers.age));
    if (!Object.values(answers).some(Boolean)) {
      status.textContent = 'Please answer at least one question before sending.';
      return;
    }

    submissionId ??= window.crypto.randomUUID();
    sending = true;
    submit.disabled = true;
    form.setAttribute('aria-busy', 'true');
    status.textContent = 'Sending your responses…';

    try {
      // The POST response can be opaque across origins. Confirm the save through
      // the read endpoint, even if the POST response is interrupted after a save.
      const response = window.fetch(apiUrl, {
        method: 'POST',
        mode: 'no-cors',
        credentials: 'omit',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify({ id: submissionId, answers, companyWebsite })
      }).catch(() => {});
      await Promise.race([response, wait(1000)]);

      for (let attempt = 0; attempt < 6; attempt += 1) {
        const result = await readStats(submissionId).catch(() => null);
        if (result?.received) {
          showCount(result.total);
          form.reset();
          form.hidden = true;
          thanks.hidden = false;
          thanks.focus();
          return;
        }
        if (attempt < 5) await wait(1200);
      }
      status.textContent = 'We couldn’t confirm the save. Your answers are still here. Please try sending again.';
    } finally {
      form.removeAttribute('aria-busy');
      sending = false;
      submit.disabled = false;
    }
  });

  function wait(milliseconds) {
    return new Promise(resolve => window.setTimeout(resolve, milliseconds));
  }

  if (!apiUrl) {
    status.textContent = 'The questionnaire isn’t accepting responses yet.';
    return;
  }

  detail.textContent = 'Checking the count…';
  refreshCount();
  window.setInterval(refreshCount, 15000);
  document.addEventListener('visibilitychange', refreshCount);
})();
