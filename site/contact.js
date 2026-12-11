// The contact form: our own markup, checks and states; Formspree only receives the post. Without this script the form
// posts natively (browser checks, then Formspree's own thank-you page), so it always works.
(() => {
  const form = document.querySelector('.reach__form');
  if (!form) return;
  form.noValidate = true; // our checks and messages replace the browser's bubbles

  const button = form.querySelector('.reach__btn');
  const status = form.querySelector('.reach__status');
  const done = document.querySelector('.reach__done');
  const fields = [...form.querySelectorAll('.field input, .field textarea')];

  const WORDS = {
    name: { missing: 'Add your name, so we know who to reply to.' },
    email: { missing: 'Add your email address, so we can reply.', format: 'That address looks incomplete. Write it as name@example.com.' },
    message: { missing: 'Write your message before sending.' },
  };
  const problem = (el) => {
    if (!el.value.trim()) return WORDS[el.name].missing;
    if (el.validity.typeMismatch || el.validity.patternMismatch) return WORDS[el.name].format;
    if (el.validity.tooLong) return 'That is longer than this form takes.';
    return '';
  };
  const show = (el, text) => {
    document.getElementById(el.getAttribute('aria-describedby')).textContent = text;
    if (text) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
  };
  const check = (el) => { const text = problem(el); show(el, text); return !text; };

  // A field is checked once the visitor has left it with something in it (or tried to send), then on every keystroke.
  fields.forEach((el) => {
    el.addEventListener('blur', () => { if (el.value.trim()) el.dataset.touched = ''; if ('touched' in el.dataset) check(el); });
    el.addEventListener('input', () => { if ('touched' in el.dataset) check(el); if (status.dataset.tone === 'error') say(''); });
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

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sending) return;
    fields.forEach((el) => { el.dataset.touched = ''; });
    const bad = fields.filter((el) => !check(el));
    if (bad.length) { say(''); bad[0].focus(); return; }
    const endpoint = form.dataset.endpoint;
    if (!endpoint) { say('Nothing was sent: this form is not connected yet.', 'error'); return; }

    busy(true);
    say('');
    try {
      const res = await fetch(endpoint, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } });
      if (res.ok) {
        const name = form.elements.name.value.trim().split(/\s+/)[0];
        done.querySelector('.reach__done-text').textContent = `Thank you, ${name}. We will reply to ${form.elements.email.value.trim()}.`;
        form.hidden = true;
        done.hidden = false;
        done.querySelector('.reach__done-title').focus();
        return;
      }
      // Formspree names the field it refused; say it in our words, at that field.
      const body = await res.json().catch(() => ({}));
      const named = (Array.isArray(body.errors) ? body.errors : []).map((x) => fields.find((el) => el.name === x.field)).filter(Boolean);
      named.forEach((el) => show(el, WORDS[el.name].format || 'Check this and send again.'));
      if (named.length) { say('Check the marked field and send again.', 'error'); named[0].focus(); }
      else say('That did not send. Try again in a minute.', 'error');
    } catch {
      say('That did not send. Check your connection and try again.', 'error');
    } finally {
      busy(false);
    }
  });
})();
