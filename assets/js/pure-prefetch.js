(() => {
    const data = document.getElementById('pure-prefetch-pages');
    if (!data) return;
    const key = value => {
        try {
            const url = new URL(value, document.baseURI);
            if (url.origin !== location.origin || url.search || !/^https?:$/.test(url.protocol)) return null;
            url.hash = '';
            return url.href;
        } catch { return null; }
    };
    const allowed = new Set(JSON.parse(data.textContent).map(key).filter(Boolean));
    const completed = new Map();
    const fresh = url => (completed.get(url) || 0) > Date.now();
    let timer = null;
    let pending = null;
    let active = null;
    let desired = null;
    const linkFor = target => target instanceof Element ? target.closest('a[href]') : null;
    function candidate(link) {
        if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return null;
        const url = key(link.href);
        return url && url !== key(location.href) && allowed.has(url) ? url : null;
    }
    function cancel() {
        clearTimeout(timer);
        timer = null;
        pending = null;
        desired = null;
        if (active) active.controller.abort();
    }
    async function start(url) {
        if (active || fresh(url) || desired !== url) return;
        const job = { url, controller: new AbortController() };
        active = job;
        try {
            const response = await fetch(url, {
                credentials: 'same-origin', cache: 'default', redirect: 'error',
                headers: { 'Accept': 'text/html,application/xhtml+xml', 'X-Pure-Prefetch': '1' },
                signal: job.controller.signal
            });
            if (!response.ok || !(response.headers.get('content-type') || '').includes('text/html')) {
                if (response.body) await response.body.cancel();
                return;
            }
            await response.arrayBuffer();
            if (!job.controller.signal.aborted) {
                const cache = response.headers.get('cache-control') || '';
                const age = Number(response.headers.get('age') || 0);
                const maxAge = Number(cache.match(/(?:^|,)\s*max-age=(\d+)/i)?.[1] || 0);
                if (!/no-store|no-cache/i.test(cache) && maxAge > age) {
                    completed.set(url, Date.now() + Math.min(60, maxAge - age) * 1000);
                }
            }
        } catch { /* Prefetch is optional; navigation remains native. */ }
        finally {
            if (active === job) active = null;
            if (desired && (desired !== url || job.controller.signal.aborted) && !timer) start(desired);
        }
    }
    function schedule(url, delay) {
        if (url && (pending === url || (active?.url === url && !active.controller.signal.aborted))) return;
        cancel();
        if (!url || fresh(url)) return;
        desired = url;
        pending = url;
        timer = setTimeout(() => {
            timer = null;
            pending = null;
            start(url);
        }, delay);
    }
    const Pure = window.Pure ||= {};
    Pure.prefetch = value => { const url = key(value); if (url && allowed.has(url) && url !== key(location.href)) schedule(url, 0); };
    document.addEventListener('pointerover', event => {
        if (event.pointerType !== 'mouse') return;
        const link = linkFor(event.target);
        if (!link || link === linkFor(event.relatedTarget)) return;
        schedule(candidate(link), 80);
    });
    document.addEventListener('pointerout', event => {
        if (event.pointerType !== 'mouse') return;
        const link = linkFor(event.target);
        if (link && link !== linkFor(event.relatedTarget) && pending === candidate(link)) cancel();
    });
    document.addEventListener('touchstart', event => {
        schedule(candidate(linkFor(event.target)), 0);
    }, { passive: true });
})();
