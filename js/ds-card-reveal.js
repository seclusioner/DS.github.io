<link rel="stylesheet" class="aplayer-secondary-style-marker" href="\DS.github.io\assets\css\APlayer.min.css"><script src="\DS.github.io\assets\js\APlayer.min.js" class="aplayer-secondary-script-marker"></script>/* Lesson 52 | Blog 2 UI card reveal | Butterfly 4.3.1
   - One entrance per card for each page load; refreshing resets the sequence.
   - Never targets the Swiper slider or its outer card.
   - Does not change the site's loading animation, typography, hover transform,
     page scrolling behavior or Hexo theme settings.
*/
(function () {
  'use strict';
  if (window.DSCardReveal && window.DSCardReveal.version === '52.1') return;

  var SELECTORS = [
    '#recent-posts > .recent-post-item.ds-article-card:not(.ads-wrap)',
    '#aside-content .card-widget',
    '#pagination',
    '#page .flink-list-item',
    '#page .gallery-group',
    '#page .gallery-card',
    '#archive .article-sort-item',
    '#category .article-sort-item',
    '#tag .article-sort-item'
  ];
  var EXCLUDED = '#swiper_container, .blog-slider, .blog-slider__item, .swiper-container, .swiper-slide';
  var observer = null;
  var tracked = new Set();
  var generation = 0;
  var stats = { eligible: 0, observed: 0, revealed: 0, finished: 0, excluded: 0, reducedMotion: false, pageLoads: 0 };

  function excluded(el) {
    return !!(el.closest(EXCLUDED) || el.matches(EXCLUDED) ||
      (el.classList.contains('recent-post-item') && el.querySelector(EXCLUDED)) ||
      el.querySelector('#swiper_container, .blog-slider, .swiper-container'));
  }
  function collect() {
    var found = Array.prototype.slice.call(document.querySelectorAll(SELECTORS.join(',')));
    var unique = [];
    found.forEach(function (el) {
      if (!unique.includes(el) && !excluded(el)) unique.push(el);
      else stats.excluded++;
    });
    return unique;
  }
  function clean(el) {
    el.classList.remove('ds-motion-pending', 'ds-motion-running');
    el.style.removeProperty('--ds-motion-delay');
  }
  function stop() {
    generation++;
    if (observer) observer.disconnect();
    observer = null;
    tracked.forEach(clean);
    tracked.clear();
  }
  function showAll() { stop(); }

  function reveal(el) {
    if (!el.classList.contains('ds-motion-pending')) return;
    el.classList.remove('ds-motion-pending');
    el.classList.add('ds-motion-running');
    stats.revealed++;
    if (observer) observer.unobserve(el);
    var myGeneration = generation;
    function completed(event) {
      if (event && event.target !== el) return;
      el.removeEventListener('animationend', completed);
      if (generation !== myGeneration) return;
      clean(el);
      tracked.delete(el);
      stats.finished++;
    }
    el.addEventListener('animationend', completed);
    // AnimationEnd may be omitted (background tab or styles disabled).
    // Avoid hidden content, without making animation state depend on timers.
    el._dsRevealDone = completed;
  }

  function init() {
    stop();
    stats.eligible = 0;
    stats.observed = 0;
    stats.revealed = 0;
    stats.finished = 0;
    stats.excluded = 0;
    stats.reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    stats.pageLoads++;
    var targets = collect();
    stats.eligible = targets.length;
    if (!('IntersectionObserver' in window) || stats.reducedMotion) return;

    observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) reveal(entry.target);
      });
    }, {
      root: null,
      rootMargin: '0px 0px -13% 0px',
      threshold: 0.06
    });

    // Prepare ALL eligible cards, including those visible on the first frame.
    // No CSS makes elements invisible unless this script has executed.
    targets.forEach(function (el, i) {
      el.style.setProperty('--ds-motion-delay', ((i % 3) * 75) + 'ms');
      el.classList.add('ds-motion-pending');
      tracked.add(el);
    });

    // One paint allows pending styles to be committed before reveal begins.
    var currentGeneration = generation;
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        if (generation !== currentGeneration || !observer) return;
        targets.forEach(function (el) { observer.observe(el); stats.observed++; });
      });
    });
  }

  window.DSCardReveal = {
    version: '52.1',
    stats: stats,
    init: init,
    reset: init,
    showAll: showAll,
    selectors: SELECTORS.slice()
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
  document.addEventListener('pjax:complete', init);
  window.addEventListener('pageshow', function (event) {
    if (event.persisted) init();
  });
})();
