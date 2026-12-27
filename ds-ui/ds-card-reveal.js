/* Lesson 54 | Blog 2 smooth direction-aware card reveal | Butterfly 4.3.1
   Replace source/ds-ui/ds-card-reveal.js from Lesson 52B.
   No animation CSS; no interaction with Butterfly's Swiper, Hover or fonts.
*/
(function () {
  'use strict';
  if (window.DSCardReveal && window.DSCardReveal.version === '54') return;

  // Adjust durations and distance here only; these are CSS px, not viewport units.
  var MOTION = {
    articleX: 30,        // Horizontal slide for ordinary article cards
    articleY: 5,         // Tiny lift for depth
    articleDuration: 450,
    mobileArticleX: 16,  // Shorter side entrance on narrow screens
    mobileArticleY: 3,
    mobileArticleDuration: 380,
    sidebarY: 12,
    sidebarDuration: 400,
    mobileSidebarY: 8,
    mobileSidebarDuration: 350,
    otherY: 10,
    otherDuration: 420,
    mobileOtherY: 7,
    mobileOtherDuration: 380,
    stagger: 16,         // Very small delay for simultaneously visible cards
    maxStagger: 32,
    rootMargin: '0px 0px 12% 0px', // Trigger a little BEFORE entering viewport
    threshold: 0.01
  };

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
  var EXCLUDE = '#swiper_container, .blog-slider, .blog-slider__item, .swiper-container, .swiper-slide';
  var queued = new Set();
  var active = new Set();
  var observer = null;
  var gateTimer = null;
  var generation = 0;
  var stats = {
    version: '54', status: 'booting', eligible: 0, observed: 0,
    revealed: 0, finished: 0, excluded: 0, reducedMotion: false,
    pageLoads: 0, loaderWaitMs: 0,
    leftSlides: 0, rightSlides: 0, liftSlides: 0, mobileMode: false
  };

  function excluded(el) {
    return Boolean(el.matches(EXCLUDE) || el.closest(EXCLUDE) || el.querySelector(EXCLUDE));
  }
  function collect() {
    var list = document.querySelectorAll(SELECTORS.join(','));
    var result = [];
    for (var i = 0; i < list.length; i++) {
      if (excluded(list[i])) { stats.excluded++; continue; }
      if (result.indexOf(list[i]) < 0) result.push(list[i]);
    }
    return result;
  }
  function stop() {
    generation++;
    if (gateTimer !== null) { clearTimeout(gateTimer); gateTimer = null; }
    if (observer) { observer.disconnect(); observer = null; }
    active.forEach(function (anim) { try { anim.cancel(); } catch (e) {} });
    active.clear();
    queued.clear();
  }
  function visible(el) {
    if (!el || !document.documentElement.contains(el)) return false;
    var style = window.getComputedStyle(el);
    var rect = el.getBoundingClientRect();
    return style.display !== 'none' && style.visibility !== 'hidden' &&
      Number.parseFloat(style.opacity || '1') > 0.03 && rect.width > 0 && rect.height > 0;
  }
  function motionFor(el) {
    // Match the actual Butterfly post-ui.pug structure:
    // .recent-post-item.ds-article-card > .recent-post-content.left/right
    // On phones, use smaller movements to avoid excessive horizontal motion.
    var narrow = stats.mobileMode;
    var article = el.matches('.ds-article-card');
    if (article) {
      var x = narrow ? MOTION.mobileArticleX : MOTION.articleX;
      var y = narrow ? MOTION.mobileArticleY : MOTION.articleY;
      var duration = narrow ? MOTION.mobileArticleDuration : MOTION.articleDuration;
      if (el.querySelector('.recent-post-content.right')) {
        return { direction: 'right', translate: x + 'px ' + y + 'px', duration: duration };
      }
      return { direction: 'left', translate: '-' + x + 'px ' + y + 'px', duration: duration };
    }
    var sidebar = Boolean(el.closest('#aside-content'));
    var lift = sidebar ? (narrow ? MOTION.mobileSidebarY : MOTION.sidebarY)
      : (narrow ? MOTION.mobileOtherY : MOTION.otherY);
    var duration2 = sidebar ? (narrow ? MOTION.mobileSidebarDuration : MOTION.sidebarDuration)
      : (narrow ? MOTION.mobileOtherDuration : MOTION.otherDuration);
    return { direction: 'up', translate: '0 ' + lift + 'px', duration: duration2 };
  }
  function reveal(el, batchNumber, expectedGeneration) {
    if (!queued.has(el)) return;
    queued.delete(el);
    if (observer) observer.unobserve(el);
    if (!document.documentElement.contains(el)) return;
    stats.revealed++;
    var m = motionFor(el);
    if (m.direction === 'left') stats.leftSlides++;
    else if (m.direction === 'right') stats.rightSlides++;
    else stats.liftSlides++;
    if (typeof el.animate !== 'function') { stats.finished++; return; }

    try {
      var delay = Math.min(MOTION.maxStagger, batchNumber * MOTION.stagger);
      var animation = el.animate(
        [ { opacity: 0, translate: m.translate },
          { opacity: 1, translate: '0 0' } ],
        { duration: m.duration, delay: delay,
          easing: 'cubic-bezier(0.21, 0.75, 0.30, 1)', fill: 'both' }
      );
      active.add(animation);
      animation.finished.then(function () {
        active.delete(animation);
        // Cancel after completion to restore original text/background/Hover CSS.
        try { animation.cancel(); } catch (e) {}
        if (generation === expectedGeneration) stats.finished++;
      }).catch(function () { active.delete(animation); });
    } catch (e) {
      console.warn('[DSCardReveal] unable to animate', e);
      stats.finished++;
    }
  }
  function mount() {
    if (!('IntersectionObserver' in window)) { stats.status = 'unsupported'; return; }
    if (stats.reducedMotion) { stats.status = 'reduced-motion'; return; }
    var nodes = collect();
    stats.eligible = nodes.length;
    if (!nodes.length) { stats.status = 'no-targets'; return; }
    var g = generation;
    observer = new IntersectionObserver(function (entries) {
      if (g !== generation) return;
      var seq = 0;
      entries.forEach(function (entry) {
        if (entry.isIntersecting && queued.has(entry.target)) reveal(entry.target, seq++, g);
      });
    }, { root: null, rootMargin: MOTION.rootMargin, threshold: MOTION.threshold });
    nodes.forEach(function (el) {
      queued.add(el);
      observer.observe(el);
      stats.observed++;
    });
    stats.status = 'ready';
  }
  function init() {
    stop();
    stats.status = 'waiting-for-loading';
    stats.pageLoads++;
    stats.eligible = stats.observed = stats.revealed = stats.finished = stats.excluded = 0;
    stats.leftSlides = stats.rightSlides = stats.liftSlides = 0;
    stats.mobileMode = Boolean(window.matchMedia &&
      window.matchMedia('(max-width: 768px)').matches);
    stats.reducedMotion = Boolean(window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var g = generation;
    var since = performance.now();
    function waitForLoader() {
      if (g !== generation) return;
      var elapsed = performance.now() - since;
      stats.loaderWaitMs = Math.round(elapsed);
      var loader = document.getElementById('loading-box');
      if (visible(loader) && elapsed < 12000) {
        gateTimer = setTimeout(waitForLoader, 60);
        return;
      }
      gateTimer = null;
      if (visible(loader)) console.warn('[DSCardReveal] Loader still visible after 12s; starting anyway.');
      // Avoid missing the first paint when loader is dismissed.
      window.requestAnimationFrame(function () {
        if (g === generation) mount();
      });
    }
    waitForLoader();
  }
  function showAll() { stop(); stats.status = 'stopped'; }

  window.DSCardReveal = {
    version: '54', stats: stats, init: init, reset: init, showAll: showAll,
    selectors: SELECTORS.slice(), motion: Object.assign({}, MOTION)
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else init();
  document.addEventListener('pjax:complete', init);
  window.addEventListener('pageshow', function (event) {
    if (event.persisted) init();
  });
})();
