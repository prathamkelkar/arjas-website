// The contact form: our own markup, checks and states; Formspree only receives the post. Without this script the form
// posts natively (browser checks, then Formspree's own thank-you page), so it always works.
// Analytics (through analytics.js) records the form's progress: which field, which error, how long, how it ended.
// It never records what is typed: no names, addresses or message text; a message's length goes as a range.
(() => {
  const form = document.querySelector('.reach__form');
  if (!form) return;
  form.noValidate = true; // our checks and messages replace the browser's bubbles

  const button = form.querySelector('.reach__btn');
  const status = form.querySelector('.reach__status');
  const done = document.querySelector('.reach__done');
  const fields = [...form.querySelectorAll('.field input, .field textarea')];

  const track = (name, props, opts) => { if (window.arjasTrack) window.arjasTrack(name, props, opts); };
  const secs = (ms) => Math.round(ms / 100) / 10;
  const lengthRange = (n) => (n < 100 ? 'under_100' : n < 500 ? '100_500' : n < 2000 ? '500_2000' : 'over_2000');
  const t0 = performance.now();
  let startedAt = null, lastField = null, hadErrors = false, attempts = 0, sent = false;
  const completed = new Set();
  track('contact_page_viewed');

  const WORDS = {
    name: { missing: 'Add your name, so we know who to reply to.' },
    email: { missing: 'Add your email address, so we can reply.', format: 'That address looks incomplete. Write it as name@example.com.' },
    message: { missing: 'Write your message before sending.' },
  };
  // Lengths are checked, never cut: a long paste is kept and the visitor told by how much it is over.
  const problem = (el) => {
    if (!el.value.trim()) return { code: 'missing', text: WORDS[el.name].missing };
    if (el.validity.typeMismatch || el.validity.patternMismatch) return { code: 'format', text: WORDS[el.name].format };
    const max = Number(el.dataset.max), over = max ? el.value.length - max : 0;
    if (over > 0) return { code: 'too_long', text: `That is ${over.toLocaleString('en-US')} characters over the ${max.toLocaleString('en-US')} this form takes.` };
    return { code: '', text: '' };
  };
  // An error is recorded when it first appears on a field or changes to a different one, not on every keystroke.
  const show = (el, text, code, trigger) => {
    document.getElementById(el.getAttribute('aria-describedby')).textContent = text;
    if (text) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
    if (code && code !== el.dataset.err) { hadErrors = true; track('contact_field_error_shown', { field: el.name, error: code, trigger }); }
    el.dataset.err = code || '';
  };
  const check = (el, trigger) => { const { code, text } = problem(el); show(el, text, code, trigger); return !text; };

  // A field is checked once the visitor has left it with something in it (or tried to send), then on every keystroke.
  fields.forEach((el) => {
    let focusedAt = 0, timeIn = 0;
    el.addEventListener('focus', () => { focusedAt = performance.now(); lastField = el.name; });
    el.addEventListener('blur', () => {
      if (focusedAt) { timeIn += performance.now() - focusedAt; focusedAt = 0; }
      if (el.value.trim()) el.dataset.touched = '';
      const ok = 'touched' in el.dataset ? check(el, 'leave_field') : false;
      if (ok && !completed.has(el.name)) {
        completed.add(el.name);
        track('contact_field_completed', { field: el.name, seconds_in_field: secs(timeIn), ...(el.name === 'message' ? { message_length: lengthRange(el.value.length) } : {}) });
      }
    });
    el.addEventListener('input', () => {
      if (startedAt === null) { startedAt = performance.now(); track('contact_form_started', { first_field: el.name, seconds_since_load: secs(startedAt - t0) }); }
      if ('touched' in el.dataset) check(el, 'typing');
      if (status.dataset.tone === 'error') say('');
    });
  });

  const say = (text, tone = '') => { status.textContent = text; status.dataset.tone = tone; };
  // While a send is in flight the button says so and refuses a second press; aria-disabled, not disabled, so a keyboard
  // user's focus stays on it.
  let sending = false;
  const busy = (on) => {
    sending = on;
    if (on) button.setAttribute('aria-disabled', 'true'); else button.removeAttribute('aria-disabled');
    button.toggleAttribute('aria-busy', on);
    button.textContent = on ? 'Sending' : 'Send';
  };
  const onForm = () => secs(performance.now() - (startedAt ?? t0));
  const failed = (reason, httpStatus) => track('contact_send_failed', { reason, status: httpStatus ?? null, attempt: attempts });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sending) return;
    fields.forEach((el) => { el.dataset.touched = ''; });
    const bad = fields.filter((el) => !check(el, 'send'));
    track('contact_send_clicked', { valid: bad.length === 0, invalid_fields: bad.map((el) => el.name) });
    if (bad.length) { say(''); bad[0].focus(); return; }
    if (form.elements._gotcha && form.elements._gotcha.value) track('contact_spam_trap_filled');
    const endpoint = form.dataset.endpoint;
    if (!endpoint) { say('Nothing was sent: this form is not connected yet.', 'error'); failed('not_connected'); return; }

    busy(true);
    attempts += 1;
    say('Sending your message.');
    // A send that has not answered in 15 seconds is given up, so the button never stays on "Sending".
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 15000);
    try {
      const res = await fetch(endpoint, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' }, signal: stop.signal });
      if (res.ok) {
        sent = true;
        track('contact_message_sent', { seconds_on_form: onForm(), attempts, message_length: lengthRange(form.elements.message.value.length) });
        // The name as typed, whole: no guessing at a first name. Focus on the region reads its title and this line.
        done.querySelector('.reach__done-text').textContent = `Thank you, ${form.elements.name.value.trim()}. We will reply to ${form.elements.email.value.trim()} within two working days.`;
        say('');
        form.hidden = true;
        done.hidden = false;
        done.focus();
        return;
      }
      // Formspree names the field it refused; say it in our words, at that field.
      const body = await res.json().catch(() => ({}));
      const named = (Array.isArray(body.errors) ? body.errors : []).map((x) => fields.find((el) => el.name === x.field)).filter(Boolean);
      named.forEach((el) => show(el, WORDS[el.name].format || 'Check this and send again.', 'refused', 'server'));
      if (named.length) { say('Check the marked field and send again.', 'error'); named[0].focus(); failed('field_refused', res.status); }
      else { say('That did not send. Try again in a minute.', 'error'); failed('server_error', res.status); }
    } catch (err) {
      const timedOut = err.name === 'AbortError';
      say(timedOut ? 'That did not send: no answer came back. Try again in a minute.' : 'That did not send. Check your connection and try again.', 'error');
      failed(timedOut ? 'timeout' : 'offline');
    } finally {
      clearTimeout(timer);
      busy(false);
    }
  });

  // Leaving after starting, without sending: how far the visitor got (never what they wrote).
  window.addEventListener('pagehide', () => {
    if (startedAt === null || sent) return;
    track('contact_form_abandoned', {
      fields_filled: fields.filter((el) => el.value.trim()).length, last_field: lastField, seconds_on_form: onForm(), had_errors: hadErrors,
    }, { transport: 'sendBeacon', send_instantly: true });
  });
})();
