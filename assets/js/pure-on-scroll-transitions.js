(() => {
function mount(scope, page) {

  // Remove nested transition attributes
  page.queryAll('[data-on-scroll-transition]').forEach(parent => {
    parent.querySelectorAll('[data-on-scroll-transition]').forEach(child => {
      if (child !== parent) {
        child.removeAttribute('data-on-scroll-transition');
        child.removeAttribute('data-on-scroll-transition-order');
      }
    });
  });

  const defaultOptions = {
    selector: '[data-on-scroll-transition]:not(.visible)',
    visibleClass: 'visible',
    root: null,
    rootMargin: '0px',
    threshold: 0.1,
    delayIncrement: 100,
    maxDelay: 500,
    batchSizeThreshold: 100
  };

  // Make defaults reusable by filter script


  function sortElements(elements) {
    return elements.sort((a, b) => {
      const orderA = parseInt(
        a.getAttribute('data-on-scroll-transition-order')
      );

      const orderB = parseInt(
        b.getAttribute('data-on-scroll-transition-order')
      );

      const hasOrderA = !isNaN(orderA);
      const hasOrderB = !isNaN(orderB);

      if (hasOrderA && hasOrderB && orderA !== orderB) {
        return orderA - orderB;
      }

      if (hasOrderA && !hasOrderB) return -1;
      if (!hasOrderA && hasOrderB) return 1;

      const rectA = a.getBoundingClientRect();
      const rectB = b.getBoundingClientRect();

      if (rectA.top !== rectB.top) {
        return rectA.top - rectB.top;
      }

      const position = a.compareDocumentPosition(b);

      if (position & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
      if (position & Node.DOCUMENT_POSITION_PRECEDING) return 1;

      return 0;
    });
  }

  function getDelay(element, index, batchLength, options) {
    const orderAttr = parseInt(
      element.getAttribute('data-on-scroll-transition-order')
    );

    const isStagger =
      element.getAttribute('data-on-scroll-transition') === 'stagger';

    /*
     * Stagger starts one step after the intersection trigger so the first
     * element also has a deliberate pause before appearing. Fade effects
     * keep their existing timing and therefore still start at 0ms.
     */
    const initialStep = isStagger ? 1 : 0;

    if (!isNaN(orderAttr)) {
      return Math.min(
        (orderAttr + initialStep) * options.delayIncrement,
        options.maxDelay
      );
    }

    if (batchLength > options.batchSizeThreshold) {
      return isStagger ? options.delayIncrement : 0;
    }

    return Math.min(
      (index + initialStep) * options.delayIncrement,
      options.maxDelay
    );
  }

  // Seamless Navigation uses the same ordering and stagger as the reveal sequence.
  const onScrollExit = (duration, outgoing, persistentSelector) => {
    const elements = sortElements([...page.queryAll('[data-on-scroll-transition].visible')].filter(element => {
      if (!element.animate || element.closest(persistentSelector) || element.querySelector(persistentSelector)) return false;
      const rect = element.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0 && rect.top < innerHeight && rect.left < innerWidth;
    }));
    return Promise.all(elements.map((element, index) => {
      const effect = element.dataset.onScrollTransition;
      const computed = getComputedStyle(element);
      const from = {opacity: computed.opacity, transform: computed.transform};
      const to = {opacity: 0, transform: computed.transform};
      if (effect === 'fadeInSlideUp') to.transform = `translateY(-20px) ${computed.transform === 'none' ? '' : computed.transform}`.trim();
      const animation = element.animate([from, to], {
        duration: effect === 'stagger' ? 0 : duration,
        delay: Math.max(0, getDelay(element, index, elements.length, defaultOptions)),
        easing: 'ease-out', fill: 'both'
      });
      outgoing.push(animation);
      return animation.finished;
    }));
  };

  function showBatch(elements, options) {
    const sortedElements = sortElements([...elements]);

    sortedElements.forEach((element, index) => {
      const delay = getDelay(
        element,
        index,
        sortedElements.length,
        options
      );

      element.style.transitionDelay = `${delay}ms`;
      element.classList.add(options.visibleClass);
    });
  }

  // Replay the same reveal effect and timing after a client-side filter.
  const replayOnScrollTransitions = (elements) => {
    const targets = Array.from(elements).filter(element =>
      element.hasAttribute('data-on-scroll-transition')
    );
    if (!targets.length) return;

    targets.forEach(element => {
      element.style.transition = 'none';
      element.classList.remove(defaultOptions.visibleClass);
    });

    // Commit the hidden state before restoring the global CSS transition.
    targets.forEach(element => void element.offsetHeight);
    targets.forEach(element => element.style.removeProperty('transition'));
    showBatch(targets, defaultOptions);
  };

  function observeBlocksChildren(options = {}) {
    if (scope.disposed) return;
    const mergedOptions = { ...defaultOptions, ...options };

    const thresholds = Array.isArray(mergedOptions.threshold)
      ? mergedOptions.threshold
      : [mergedOptions.threshold];

    const visibilityThreshold = Math.min(
      ...thresholds.filter(value => typeof value === 'number' && value > 0),
      1
    );

    const meetsVisibilityThreshold = ratio =>
      ratio >= visibilityThreshold;

    const observerOptions = {
      root: mergedOptions.root,
      rootMargin: mergedOptions.rootMargin,
      threshold: mergedOptions.threshold
    };

    const observer = scope.observer(IntersectionObserver, (entries, observer) => {

      const intersectingElements = entries
        .filter(entry =>
          entry.isIntersecting &&
          !entry.target.classList.contains(mergedOptions.visibleClass) &&
          meetsVisibilityThreshold(entry.intersectionRatio)
        )
        .map(entry => entry.target);

      if (!intersectingElements.length) {
        return;
      }

      /*
       * Sort the complete observer batch before applying delays.
       * This keeps the visual order stable even when the browser
       * returns IntersectionObserver entries in a different order.
       */
      showBatch(intersectingElements, mergedOptions);

      intersectingElements.forEach(element => {
        observer.unobserve(element);
      });

    }, observerOptions);

    const elements = Array.from(
      page.queryAll(mergedOptions.selector)
    );

    const initiallyVisible = [];
    const remaining = [];

    elements.forEach(element => {
      const rect = element.getBoundingClientRect();

      const visibleWidth = Math.max(
        0,
        Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0)
      );

      const visibleHeight = Math.max(
        0,
        Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0)
      );

      const elementArea = rect.width * rect.height;
      const visibleArea = visibleWidth * visibleHeight;
      const visibilityRatio = elementArea > 0
        ? visibleArea / elementArea
        : 0;

      /*
       * For the initial page-load sequence, any element that already touches
       * the viewport belongs to the initial batch — even if only a few pixels
       * are visible. The regular IntersectionObserver keeps using the configured
       * visibility threshold for elements that enter later while scrolling.
       */
      if (visibilityRatio > 0) {
        initiallyVisible.push(element);
      } else {
        remaining.push(element);
      }
    });

    /*
     * Handle all transition elements already intersecting the viewport
     * as one ordered initial batch.
     *
     * The two animation frames ensure the initial hidden state is painted
     * before the visible class is added.
     */
    if (initiallyVisible.length) {
      const sortedInitialElements = sortElements([
        ...initiallyVisible
      ]);

      sortedInitialElements.forEach((element, index) => {
        const delay = getDelay(
          element,
          index,
          sortedInitialElements.length,
          mergedOptions
        );

        element.style.transitionDelay = `${delay}ms`;
      });

      scope.frame(() => {
        scope.frame(() => {
          sortedInitialElements.forEach(element => {
            element.classList.add(
              mergedOptions.visibleClass
            );
          });
        });
      });
    }

    /*
     * Do not let the IntersectionObserver create a second batch while the
     * initial stagger is still running. Otherwise an element that only just
     * enters the viewport can receive a fresh, short delay and appear before
     * later elements from the initial batch.
     *
     * Start observing the remaining elements only after the largest initial
     * transition delay has elapsed. With no initial batch, observation starts
     * immediately.
     */
    const startObservingRemaining = () => {
      remaining.forEach(element => {
        observer.observe(element);
      });
    };

    if (initiallyVisible.length) {
      const sortedInitialElements = sortElements([
        ...initiallyVisible
      ]);

      const maxInitialDelay = sortedInitialElements.reduce(
        (maxDelay, element, index) => Math.max(
          maxDelay,
          getDelay(
            element,
            index,
            sortedInitialElements.length,
            mergedOptions
          )
        ),
        0
      );

      scope.timeout(
        startObservingRemaining,
        maxInitialDelay + mergedOptions.delayIncrement
      );
    } else {
      startObservingRemaining();
    }
  }

  /*
   * Wait two frames before initialization so browsers such as Safari
   * have time to restore the previous scroll position after reload.
   */
  scope.frame(() => {
    scope.frame(() => {
      /*
       * Organizers can still be settling their initial geometry while
       * self-hosted videos receive their metadata. If an organizer exposes
       * an initialReady promise, wait for that final geometry before taking
       * the viewport snapshot used for the first fade-in batch.
       *
       * Organizers without pending video geometry resolve immediately, so
       * ordinary pages keep the existing two-frame startup behavior.
       */
      const organizerReady = window.PureOrganizer?.initialReady;

      if (organizerReady && typeof organizerReady.then === 'function') {
        organizerReady
          .catch(() => undefined)
          .then(() => observeBlocksChildren());
      } else {
        observeBlocksChildren();
      }
    });
  });

  scope.activate = () => {
    window.onScrollTransitionDefaults = { ...defaultOptions };
    window.Pure.onScrollExit = onScrollExit;
    window.replayOnScrollTransitions = replayOnScrollTransitions;
    window.observeBlocksChildren = observeBlocksChildren;
  };
  if (page === Pure.getPageContext()) scope.activate();

}

Pure.registerPage('on-scroll-transitions', () => {
let current;
const module = { init(page = Pure.getPageContext()) {
  module.destroy();
  const scope = current = { disposed: false, cleanups: [],
    listen(target, type, callback, options) { target.addEventListener(type, callback, options); this.cleanups.push(() => target.removeEventListener(type, callback, options)); },
    observer(Type, callback, options) { const observer = new Type((...args) => { if (!this.disposed) callback(...args); }, options); this.cleanups.push(() => observer.disconnect()); return observer; },
    frame(callback) { return requestAnimationFrame((...args) => { if (!this.disposed) callback(...args); }); },
    timeout(callback, delay) { return setTimeout(() => { if (!this.disposed) callback(); }, delay); }
  };
  mount(scope, page);
}, activate() { current?.activate?.(); }, destroy() { if (!current) return; current.disposed = true; for (const cleanup of current.cleanups.reverse()) { try { cleanup(); } catch (error) { console.error(error); } } current = null; } };
return module;
});
})();
