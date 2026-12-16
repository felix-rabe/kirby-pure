(() => {
  const settings = JSON.parse(document.getElementById('pure-seamless-navigation-settings').textContent);
  const allowed = new Set(JSON.parse(document.getElementById('pure-prefetch-pages').textContent).map(x => new URL(x, location.href).href));
  const Pure = window.Pure ||= {};
  const emit = (name, detail, cancelable = false) => document.dispatchEvent(new CustomEvent('pure:' + name, {detail, cancelable}));
  let busy = false, current = location.href;
  let customTransition = null;

  let loadingTimer = null;
  let loadingStyle = null;
  let loadingCircle = null;
  let pointerX = innerWidth / 2;
  let pointerY = innerHeight / 2;

  document.addEventListener('pointermove', event => {
    pointerX = event.clientX;
    pointerY = event.clientY;

    if (loadingCircle?.classList.contains('at-pointer')) {
      loadingCircle.style.left = pointerX + 'px';
      loadingCircle.style.top = pointerY + 'px';
    }
  }, { passive: true });

  function stopLoadingIndicator() {
    clearTimeout(loadingTimer);
    loadingTimer = null;
    loadingStyle?.remove();
    loadingCircle?.remove();
    loadingStyle = null;
    loadingCircle = null;
  }

  function startLoadingIndicator() {
    stopLoadingIndicator();

    loadingTimer = setTimeout(() => {
      const desktop = matchMedia(
        '(hover: hover) and (pointer: fine)'
      ).matches;

      loadingStyle = document.createElement('style');

      loadingStyle.textContent = `
        @keyframes pure-loading-spin {
          to { transform: rotate(360deg); }
        }

        #pure-loading-indicator {
          position: fixed;
          top: 50%;
          left: 50%;
          width: 20px;
          height: 20px;
          transform: translate(-50%, -50%);
          mix-blend-mode: difference;
          pointer-events: none;
          z-index: 2147483647;
        }

        #pure-loading-indicator::before {
          content: '';
          display: block;
          width: 100%;
          height: 100%;
          box-sizing: border-box;
          border: 2px solid white;
          border-right-color: transparent;
          border-radius: 50%;
          animation: pure-loading-spin 0.8s linear infinite;
        }

        @media (prefers-reduced-motion: reduce) {
          #pure-loading-indicator::before {
            animation: none;
          }
        }
      `;

      if (desktop) {
        loadingStyle.textContent += `
          html, html * {
            cursor: none !important;
          }
        `;
      }

      loadingCircle = document.createElement('div');
      loadingCircle.id = 'pure-loading-indicator';
      loadingCircle.setAttribute('role', 'status');
      loadingCircle.setAttribute('aria-label', 'Loading');

      if (desktop) {
        loadingCircle.classList.add('at-pointer');
        loadingCircle.style.left = pointerX + 'px';
        loadingCircle.style.top = pointerY + 'px';
      }

      document.head.append(loadingStyle);
      document.body.append(loadingCircle);
    }, 1000);
  }

  Pure.setTransition = handler => {
    if (handler !== null && typeof handler !== 'function') throw new TypeError('Expected a transition function or null');
    customTransition = handler;
  };
  const positions = new Map();
  const eligible = url => url.origin === location.origin && !url.search && allowed.has(url.href.split('#')[0]);
  // Custom scripts explicitly opt in to a persistent, lifecycle-managed runtime.
  const executable = doc => [...doc.querySelectorAll('script')].filter(s => !['application/json','application/ld+json'].includes(s.type));
  const scriptKey = (s, base) => JSON.stringify([new URL(s.getAttribute('src'),base).href, s.type, s.integrity, s.crossOrigin, s.referrerPolicy, s.noModule]);
  const managed = (s, base) => s.hasAttribute('src') && s.hasAttribute('data-pure-seamless-navigation-managed') && new URL(s.getAttribute('src'),base).origin === location.origin;
  const loaded = new Map();
  // This script can execute before the parser reaches later managed scripts.
  // Capture the complete initial document once parsing and deferred scripts finish.
  const rememberInitialScripts = () => {
    for (const s of executable(document)) {
      if (managed(s, location.href)) loaded.set(scriptKey(s, location.href), s);
    }
  };
  const initialScriptsReady = new Promise(resolve => {
    const ready = () => { rememberInitialScripts(); resolve(); };
    if (document.readyState === 'complete') ready();
    else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready, { once: true });
    else window.addEventListener('load', ready, { once: true });
  });
  const styleNodes = doc => [...doc.querySelectorAll('head link[rel="stylesheet"], head style')];
  const styleKey = (n,base) => JSON.stringify([n.tagName,[...n.attributes].map(a=>[a.name,a.name==='href'?new URL(a.value,base).href:a.value]).sort(),n.textContent]);
  const waitLoad = (node, parent) => new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>done(false),10000);
    function done(ok){clearTimeout(timer);node.onload=node.onerror=null;if(ok)resolve();else{node.remove();reject(Error('Asset load failed'));}}
    node.onload=()=>done(true);node.onerror=()=>done(false);parent.append(node);
  });
  async function prepareStyles(next,base){
    const old=styleNodes(document), pool=new Map(old.map(n=>[styleKey(n,location.href),n]));
    const desired=[], staged=[];
    try {
      for(const source of styleNodes(next)){
        const key=styleKey(source,base); let node=pool.get(key);
        if(node){pool.delete(key);desired.push({node});continue;}
        node=document.importNode(source,true);const media=node.getAttribute('media');node.media='not all';
        if(node.tagName==='LINK')node.href=new URL(source.getAttribute('href'),base).href;
        staged.push(node);desired.push({node,media,staged:true});
        if(node.tagName==='LINK')await waitLoad(node,document.head);else document.head.append(node);
      }
      return {
        activate(){for(const x of desired)if(x.staged){if(x.media===null)x.node.removeAttribute('media');else x.node.setAttribute('media',x.media);}},
        deactivate(){for(const x of desired)if(x.staged)x.node.media='not all';},
        commit(){
          for(const n of old)if(!desired.some(x=>x.node===n))n.remove();
          // Preserve the cascade order without detaching stylesheets that are
          // already in the right position. Re-appending an existing link can
          // reload the sheet and its fonts, especially with caches disabled.
          let anchor = null;
          for(let i=desired.length-1;i>=0;i--){
            const node=desired[i].node;
            if(anchor && !(node.compareDocumentPosition(anchor) & Node.DOCUMENT_POSITION_FOLLOWING)) {
              document.head.insertBefore(node,anchor);
            }
            anchor=node;
          }
          for(const x of desired)if(x.staged){
            if(x.media===null)x.node.removeAttribute('media');
            else x.node.setAttribute('media',x.media);
          }
        },
        cleanup(){staged.forEach(n=>n.remove());}
      };
    }catch(e){staged.forEach(n=>n.remove());throw e;}
  }
  async function loadScripts(sources,base){
    for(const source of sources){const key=scriptKey(source,base);if(loaded.has(key))continue;
      const node=document.createElement('script');for(const a of source.attributes)node.setAttribute(a.name,a.value);
      node.src=new URL(source.getAttribute('src'),base).href;node.async=false;
      await waitLoad(node,document.head);loaded.set(key,node);
    }
  }
  const attrs = (a,b) => { for (const x of [...a.attributes]) a.removeAttribute(x.name); for (const x of b.attributes) a.setAttribute(x.name,x.value); };
  const animate = async (element, frames, duration) => { if (!duration || !element.animate) return; const animation = element.animate(frames,{duration,easing:'ease-in-out',fill:'forwards'}); try { await animation.finished; } finally { animation.cancel(); } };
  const persistentSelector = '#site-header, [data-pure-transition-persist]';
  // Fade content only. Split around nested persistent elements if necessary.
  function fadeTargets() {
    const targets = [];
    function visit(node) {
      if (node.matches(persistentSelector)) return;
      if (node.querySelector(persistentSelector)) {
        [...node.children].forEach(visit);
      } else targets.push(node);
    }
    document.querySelectorAll('main, #site-footer, body > footer').forEach(node => {
      if (!node.parentElement.closest('main, #site-footer, body > footer')) visit(node);
    });
    return targets;
  }
  // Initial document only: Seamless Navigation swaps retain this script rather than rerunning it.
  if (['fade', 'crossfade'].includes(settings.transition) &&
      settings.onScrollTransitions === false &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const duration = Math.max(0, Math.min(2000, Number(settings.duration) || 0));
    const animations = duration ? fadeTargets().filter(node => node.animate).map(node =>
      node.animate([{opacity:0}, {opacity:1}], {duration, easing:'ease-in-out'})
    ) : [];
    if (animations.length) {
      const cancel = () => animations.forEach(animation => animation.cancel());
      document.addEventListener('pure:beforeNavigate', cancel, {once:true});
      Promise.allSettled(animations.map(animation => animation.finished)).then(() =>
        document.removeEventListener('pure:beforeNavigate', cancel)
      );
    }
  }
  function namePersistent() {
    const nodes = [...document.querySelectorAll(persistentSelector)].filter(n => !n.parentElement.closest(persistentSelector));
    return nodes.map((node,i) => {
      const previous = node.style.getPropertyValue('view-transition-name');
      const priority = node.style.getPropertyPriority('view-transition-name');
      const name = node.id === 'site-header' ? 'pure-persist-header' : `pure-persist-${i}`;
      node.style.setProperty('view-transition-name',name,'important');
      return {node,previous,priority,name};
    });
  }
  function restoreNames(entries) {
    entries.forEach(({node,previous,priority}) => {
      if(previous) node.style.setProperty('view-transition-name',previous,priority);
      else node.style.removeProperty('view-transition-name');
    });
  }
  function fallback(url, pop) { if (pop) location.reload(); else location.assign(url); }
  async function navigate(value, options = {}) {
    const url = new URL(value, location.href);
    if (!eligible(url)) { fallback(url.href, options.pop); return false; }
    if (busy) { fallback(url.href, options.pop); return false; }
    const detail = {url: url.href, options, document: null};
    if (!emit('beforeNavigate',detail,true)) return false;
    busy = true;
    startLoadingIndicator();
    let stagedStyles, committed=false, fadeStyle, scrollbarStyle;
    const outgoing=[];
    try {
      await initialScriptsReady;
      positions.set(current,[scrollX,scrollY]);
      const response = await fetch(url.href.split('#')[0],{credentials:'same-origin',headers:{Accept:'text/html,application/xhtml+xml'}});
      if (!response.ok || response.redirected || !response.headers.get('content-type')?.includes('text/html')) throw Error('Unsupported response');
      const next = new DOMParser().parseFromString(await response.text(),'text/html');
      if (!next.querySelector('main') || !document.querySelector('main') || !next.getElementById('pure-seamless-navigation-settings') || next.querySelector('base') || document.querySelector('base')) throw Error('Unsupported document');
      const sources=executable(next);
      if(executable(document).some(s=>!managed(s,current)) || sources.some(s=>!managed(s,url.href))) throw Error('Unmanaged script');
      // Body styles are replaced with markup; head styles are staged before the swap.
      if (next.querySelector('form') || document.querySelector('form')) throw Error('Form page');
      detail.document = next;
      if (!emit('beforeSwap',detail,true)) return false;
      stagedStyles=await prepareStyles(next,url.href);
      stopLoadingIndicator();
      // Keep viewport scrollbars hidden across the document swap without locking scroll.
      // Insert after style preparation so the head reconciliation does not remove it.
      scrollbarStyle = document.createElement('style');
      scrollbarStyle.textContent = `
        html, body, [data-pure-prepared-page] { scrollbar-width: none !important; }
        html::-webkit-scrollbar, body::-webkit-scrollbar,
        [data-pure-prepared-page]::-webkit-scrollbar {
          display: none !important; width: 0 !important; height: 0 !important;
        }
        html::-webkit-scrollbar-thumb, body::-webkit-scrollbar-thumb {
          background: transparent !important; border: 0 !important;
        }
      `;
      document.head.append(scrollbarStyle);
      // Apply scrollbar styling before any transition or viewport change.
      if (!document.hidden) await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const mode = options.transition ?? settings.transition;
      const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : Math.max(0,Math.min(2000,Number(options.duration ?? settings.duration)||0));
      const cross = mode === 'crossfade' && duration && typeof document.startViewTransition === 'function';
      const fade = duration && (mode === 'fade' || (mode === 'crossfade' && !cross));
      const skipInitialReveal = mode === 'crossfade' && duration;
      const fadeIn = fade && !(mode === 'fade' && settings.onScrollTransitions === true);
      if (fade) await Promise.all(fadeTargets().map(node => { if(!node.animate)return; const a=node.animate([{opacity:1},{opacity:0}],{duration:duration/2,easing:'ease-in-out',fill:'forwards'});outgoing.push(a);return a.finished; }));
      if (mode === 'followOnScroll' && duration && settings.onScrollTransitions) {
        await Pure.onScrollExit?.(duration, outgoing, persistentSelector);
      }
      // Phase 1: commit the prepared document and load its managed scripts.
      const mountDocument = async (preparedPage) => {
        Pure.destroy();
        stagedStyles.commit(); committed=true;
        if (!options.pop) history.pushState({pure:true},'',url.href);
        current = url.href;
        attrs(document.documentElement,next.documentElement);
        attrs(document.body,next.body);
        // Scripts are already loaded; retain their original nodes and replace markup only.
        const retained = [...document.body.querySelectorAll('script[src]')];
        next.body.querySelectorAll('script[src]').forEach(s=>s.remove());
        // Opt-in DOM identity preservation. Match unique keys and compatible tags.
        // Incoming markup remains authoritative; lifecycle handlers rebind on init.
        const incoming = document.createDocumentFragment();
        for (const node of next.body.childNodes) incoming.append(document.importNode(node, true));
        if (preparedPage) {
          const targetMain = incoming.querySelector('main');
          if (!targetMain) throw Error('Missing incoming main');
          targetMain.replaceWith(preparedPage.main);
        }
        const selector = '[data-pure-persist]';
        const existing = [...document.body.querySelectorAll(selector)];
        const destinations = [...incoming.querySelectorAll(selector)];
        for (const target of destinations) {
          const key = target.getAttribute('data-pure-persist');
          if (!key || target.parentElement?.closest(selector)) continue;
          const matches = existing.filter(node => node.getAttribute('data-pure-persist') === key);
          if (matches.length !== 1 || destinations.filter(node => node.getAttribute('data-pure-persist') === key).length !== 1) continue;
          const node = matches[0];
          if (node.localName !== target.localName || node.namespaceURI !== target.namespaceURI || node.parentElement?.closest(selector)) continue;
          attrs(node, target);
          node.replaceChildren(...target.childNodes);
          target.replaceWith(node);
        }
        document.body.replaceChildren(incoming,...retained);
        if (fadeIn) { fadeStyle=document.createElement('style');fadeStyle.textContent='[data-pure-fade-incoming]{opacity:0}';document.head.append(fadeStyle);fadeTargets().forEach(node => { node.dataset.pureFadeIncoming = ''; }); }
        document.title = next.title;
        const meta = 'meta:not([charset]), link[rel="canonical"], link[rel="alternate"], script[type="application/ld+json"]';
        document.head.querySelectorAll(meta).forEach(n=>n.remove());
        next.head.querySelectorAll(meta).forEach(n=>document.head.append(document.importNode(n,true)));
        await loadScripts(sources,url.href);
        emit('afterSwap',detail);
      };
      // Phase 2: initialize the mounted document and restore its viewport.
      const initializeDocument = (preparedPage) => {
        if (!skipInitialReveal && !preparedPage) Pure.init();
        const pos = options.pop ? positions.get(current) : null;
        if (pos) scrollTo(...pos); else if (url.hash) { let target; try { target=document.getElementById(decodeURIComponent(url.hash.slice(1))); } catch {} if(target) target.scrollIntoView(); else scrollTo(0,0); } else scrollTo(0,0);
        if (preparedPage) Pure.adoptPageContext(preparedPage.page);
        if (skipInitialReveal) {
          Pure.init();
          // Measure the final layout, not the translated hidden state. Disable
          // CSS transitions while committing the incoming viewport snapshot.
          const targets = [...document.querySelectorAll('[data-on-scroll-transition]:not(.visible)')];
          const saved = targets.map(node => ({node,
            transition: node.style.getPropertyValue('transition'),
            priority: node.style.getPropertyPriority('transition')
          }));
          saved.forEach(({node}) => {
            node.style.setProperty('transition', 'none', 'important');
            node.classList.add('visible');
          });
          const outside = targets.filter(node => {
            const rect = node.getBoundingClientRect();
            return !(rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth);
          });
          outside.forEach(node => node.classList.remove('visible'));
          // Flush the final states before restoring the normal scroll transitions.
          void document.documentElement.offsetHeight;
          saved.forEach(({node, transition, priority}) => {
            if (transition) node.style.setProperty('transition', transition, priority);
            else node.style.removeProperty('transition');
          });
        }
      };
      // Preserve the existing atomic swap contract for all transitions.
      const swap = async (preparedPage) => {
        await mountDocument(preparedPage);
        initializeDocument(preparedPage);
        emit('afterMount',detail);
      };
      if (mode === 'custom' && duration && customTransition) {
        let active = true, swapPromise, preparedPromise;
        let prepared;
        const disposePrepared = () => {
          if (!prepared) return;
          const {page, layer} = prepared;
          prepared = undefined;
          try { Pure.destroyPageModules(page); }
          finally { layer.remove(); stagedStyles.deactivate(); }
        };
        // Experimental opt-in: stage a live main with independent page modules.
        const preparePage = () => {
          if (!active || swapPromise) return Promise.reject(Error('Transition has ended or swap started'));
          return preparedPromise ||= (async () => {
            await loadScripts(sources,url.href);
            stagedStyles.activate();
            const layer = document.createElement('div');
            layer.setAttribute('data-pure-prepared-page','');
            layer.inert = true;
            layer.setAttribute('aria-hidden','true');
            layer.style.cssText = 'position:fixed;inset:0;z-index:99999;overflow:auto;background:white;visibility:hidden;pointer-events:none';
            const main = document.importNode(next.querySelector('main'),true);
            main.querySelectorAll('script').forEach(node => node.remove());
            // Carry destination-local inline variables and language without changing the live body.
            for (const source of [next.documentElement, next.body]) {
              for (const name of source.style) {
                if (name.startsWith('--')) layer.style.setProperty(name, source.style.getPropertyValue(name), source.style.getPropertyPriority(name));
              }
            }
            layer.lang = next.documentElement.lang || document.documentElement.lang;
            layer.append(main);
            const page = Pure.createPageContext(layer,url.href);
            prepared = {page,layer,main};
            try {
              document.body.append(layer);
              emit('beforePreparePageModules', {...detail, page, layer, main});
              Pure.mountPageModules(page);
              emit('afterPreparePageModules', {...detail, page, layer, main});
              return Object.freeze({page,layer,main});
            } catch(error) { disposePrepared(); throw error; }
          })();
        };
        const update = () => {
          if (!active) return Promise.reject(Error('Transition has ended'));
          return swapPromise ||= (async () => {
            if (preparedPromise) await preparedPromise;
            if (!prepared) { await swap(); return; }
            const adopting = prepared;
            // Keep the actual main and its instances; the temporary layer is removed by the body swap.
            await swap(adopting);
            prepared = undefined;
            adopting.layer.remove();
          })();
        };
        try {
          await customTransition({ ...detail, duration, swap: update, preparePage });
          await update();
        } finally {
          active = false;
          try {
            if (swapPromise) await swapPromise;
            else if (preparedPromise) await preparedPromise;
          } finally { disposePrepared(); }
        }
      } else if (cross) {
        const oldNames=namePersistent(); let newNames=[];
        const style=document.createElement('style'); style.textContent=`::view-transition-old(root),::view-transition-new(root){animation-duration:${duration}ms;animation-timing-function:ease-in-out}`;document.head.append(style);
        const addRules = entries => { for(const {name} of entries) style.textContent += `::view-transition-group(${name}){animation:none;z-index:1}::view-transition-old(${name}){animation:none;opacity:0}::view-transition-new(${name}){animation:none;opacity:1}`; };
        addRules(oldNames);
        try { await document.startViewTransition(async()=>{await swap();newNames=namePersistent();addRules(newNames);}).finished; }
        finally { restoreNames(oldNames);restoreNames(newNames);style.remove(); }
      } else {
        if(fadeIn) {
          await swap(); const nodes=fadeTargets(); const animations=nodes.map(node=>animate(node,[{opacity:0},{opacity:1}],duration/2)); nodes.forEach(node=>delete node.dataset.pureFadeIncoming); await Promise.all(animations);
        } else await swap();
      }
      // Keep scrollbar suppression through the final viewport paint.
      if (!document.hidden) await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      emit('afterNavigate',detail); return true;
    } catch(error) { console.warn('Pure Seamless Navigation: native fallback',error); fallback(url.href,options.pop || current===url.href); return false; }
    finally { scrollbarStyle?.remove(); stopLoadingIndicator(); outgoing.forEach(a=>a.cancel());fadeStyle?.remove();document.querySelectorAll('[data-pure-fade-incoming]').forEach(node=>delete node.dataset.pureFadeIncoming);if(stagedStyles && !committed)stagedStyles.cleanup(); busy=false; }
  }
  Pure.navigate = navigate;
  document.addEventListener('click',event=>{
    if(event.defaultPrevented || event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const a=event.target instanceof Element && event.target.closest('a[href]');
    if(!a || a.closest('[data-no-seamless-navigation], [data-pure-no-seamless-navigation]') || a.hasAttribute('download') || (a.target && a.target!=='_self') || a.relList.contains('external')) return;
    const url=new URL(a.href,location.href);
    // Ignore clicks on the current page; preserve native fragment navigation.
    if (url.href === location.href && !url.hash && eligible(url)) { event.preventDefault(); return; }
    if(!eligible(url) || url.href.split('#')[0]===location.href.split('#')[0]) return;
    event.preventDefault(); navigate(url.href);
  });
  history.scrollRestoration='manual';
  window.addEventListener('popstate',()=>{ if(location.href.split('#')[0]===current.split('#')[0]) {current=location.href;return;} navigate(location.href,{pop:true,transition:['none', 'custom'].includes(settings.transition) ? 'none' : 'fade'}); });
})();
