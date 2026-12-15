// Display Pure's bundled login image. To customize, replace
// assets/icons/log-in-logo.png in this plugin.
(() => {
  const prefix = location.pathname.split('/panel')[0];
  const logo = `${prefix}/media/plugins/kirbypure/core/icons/log-in-logo.png`;

  function updateLogo() {
    const form = document.querySelector('.k-login-form');
    if (!form) return;
    let img = form.querySelector('.pure-login-logo');
    if (!img) {
      img = document.createElement('img');
      img.className = 'pure-login-logo';
      img.alt = '';
      form.prepend(img);
    }
    if (img.getAttribute('src') !== logo) {
      img.onerror = () => { img.style.display = 'none'; };
      img.src = logo;
    }
  }

  updateLogo();
  new MutationObserver(updateLogo).observe(document.documentElement, {childList: true, subtree: true});
})();

// Keep transition settings visible, but inactive without Seamless Navigation.
(() => {
  const field = (name, label) => {
    const fields = document.querySelectorAll('.k-field');
    return Array.from(fields).find(el =>
      (el.getAttribute('data-name') || '').toLowerCase() === name.toLowerCase() ||
      el.classList.contains(`k-field-name-${name.toLowerCase()}`) ||
      el.querySelector('.k-field-header .k-label')?.textContent.trim() === label
    );
  };
  const readToggle = el => {
    const checkbox = el.querySelector('input[type="checkbox"]');
    if (checkbox) return checkbox.checked;
    const button = el.querySelector('[aria-checked], [aria-pressed]');
    if (button) return (button.getAttribute('aria-checked') ?? button.getAttribute('aria-pressed')) === 'true';
    for (const node of [el, ...el.querySelectorAll('.k-toggle-input, .k-input, button')]) {
      const value = node.__vue__?.value;
      if (typeof value === 'boolean') return value;
      const data = node.getAttribute('data-value');
      if (data === 'true' || data === 'false') return data === 'true';
    }
    return null;
  };
  let pending = false;
  const sync = () => {
    pending = false;
    const toggle = field('ajaxNavigation', 'Seamless Navigation');
    const enabled = toggle ? readToggle(toggle) : null;
    for (const [name, label] of [
      ['ajaxPageTransition', 'Page Transition'],
      ['ajaxPageTransitionDuration', 'Page Transition Duration']
    ]) {
      const target = field(name, label);
      if (!target) continue;
      const disabled = enabled === false;
      if (target.classList.contains('pure-navigation-disabled') === disabled) continue;
      target.classList.toggle('pure-navigation-disabled', disabled);
      target.inert = disabled;
    }
  };
  const schedule = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(sync);
  };
  new MutationObserver(schedule).observe(document.documentElement, {
    subtree: true, childList: true, attributes: true,
    attributeFilter: ['aria-checked', 'aria-pressed', 'data-value', 'checked', 'class']
  });
  document.addEventListener('change', schedule, true);
  document.addEventListener('click', schedule, true);
  schedule();
})();
