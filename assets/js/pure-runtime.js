(() => {
  const Pure = window.Pure ||= {};
  const modules = new Map();
  const instances = new Map();
  let swapping = false;
  let currentContext;
  const roots = new WeakMap();
  Pure.createPageContext = (root = document, url = location.href) => {
    if (!root || typeof root.querySelectorAll !== 'function') throw new TypeError('Invalid Pure page root');
    const page = Object.freeze({ get root() { return roots.get(page); }, url: new URL(url, location.href).href,
      query: selector => page.root.querySelector(selector),
      queryAll: selector => [...page.root.querySelectorAll(selector)] });
    roots.set(page, root);
    return page;
  };
  const context = () => currentContext ||= Pure.createPageContext();
  Pure.getPageContext = context;
  const validate = module => {
    if (typeof module?.init !== 'function' || typeof module?.destroy !== 'function') throw new TypeError('Invalid Pure module');
    return module;
  };
  function mount(name, entry, page) {
    let active = instances.get(page);
    if (!active) instances.set(page, active = new Map());
    if (active.has(name)) return;
    const module = entry.factory ? validate(entry.factory()) : entry.module;
    active.set(name, module);
    try { module.init(page); } catch (error) { active.delete(name); try { module.destroy(page); } catch {} throw error; }
  }
  function register(name, entry, { immediate = false, initial = true } = {}) {
    if (!name || modules.has(name)) throw new Error('Invalid or duplicate Pure module: ' + name);
    modules.set(name, entry);
    if (!initial || swapping) return;
    if (!immediate && document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => { if (!swapping) mount(name, entry, context()); }, { once: true });
    } else mount(name, entry, context());
  }
  Pure.register = (name, module, options) => register(name, { module: validate(module) }, options);
  Pure.registerPage = (name, factory, options) => {
    if (typeof factory !== 'function') throw new TypeError('Invalid Pure module factory');
    register(name, { factory }, options);
  };
  Pure.mountPageModules = page => {
    if (!page || page === currentContext) throw new Error('Expected an independent page context');
    try { modules.forEach((entry, name) => { if (entry.factory) mount(name, entry, page); }); }
    catch (error) { Pure.destroyPageModules(page); throw error; }
  };
  Pure.destroyPageModules = page => {
    const active = instances.get(page);
    if (!active) return;
    for (const [name, module] of [...active].reverse()) {
      if (!modules.get(name)?.factory) continue;
      try { module.destroy(page); } catch (error) { console.error(error); }
      active.delete(name);
    }
    if (!active.size) instances.delete(page);
  };
  Pure.destroy = () => {
    swapping = true;
    const page = context();
    const active = instances.get(page);
    if (active) for (const module of [...active.values()].reverse()) module.destroy(page);
    instances.delete(page);
    currentContext = undefined;
  };
  // Adopt a prepared context without destroying its page module instances.
  Pure.adoptPageContext = page => {
    if (!roots.has(page) || (currentContext && instances.has(currentContext))) throw new Error('Expected a prepared context after destroy');
    roots.set(page, document);
    currentContext = page;
    swapping = false;
    modules.forEach((entry, name) => mount(name, entry, page));
    for (const module of instances.get(page)?.values() || []) module.activate?.(page);
  };
  Pure.init = (pageContext = Pure.createPageContext()) => {
    currentContext = pageContext;
    swapping = false;
    modules.forEach((entry, name) => mount(name, entry, pageContext));
  };
})();
