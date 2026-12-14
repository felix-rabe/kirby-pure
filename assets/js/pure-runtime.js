(() => {
  const Pure = window.Pure ||= {};
  const modules = new Map();
  let swapping = false;
  Pure.register = (name, module, { immediate = false, initial = true } = {}) => {
    if (!name || typeof module?.init !== 'function' || typeof module?.destroy !== 'function') throw new TypeError('Invalid Pure module');
    if (modules.has(name)) throw new Error('Duplicate Pure module: ' + name);
    modules.set(name, module);
    if (!initial || swapping) return;
    if (!immediate && document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => module.init(), { once: true });
    } else module.init();
  };
  Pure.destroy = () => { swapping = true; [...modules.values()].reverse().forEach(module => module.destroy()); };
  Pure.init = () => { swapping = false; modules.forEach(module => module.init()); };
})();
