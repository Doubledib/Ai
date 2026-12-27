// ==UserScript==
// @name         Quiet
// @description  Social media without the algorithm: following-only feeds, no reels, no shorts, no suggestions.
// @version      1.0.0
// @author       Adib
// @match        *://*.instagram.com/*
// @match        *://*.youtube.com/*
// @match        *://*.reddit.com/*
// @match        *://*.linkedin.com/*
// @match        *://x.com/*
// @match        *://twitter.com/*
// @match        *://*.facebook.com/*
// @match        *://*.tiktok.com/*
// @match        *://doubledib.github.io/*
// @run-at       document-start
// @inject-into  content
// @noframes
// @grant        none
// @updateURL    https://doubledib.github.io/Ai/quiet/quiet.user.js
// @downloadURL  https://doubledib.github.io/Ai/quiet/quiet.user.js
// ==/UserScript==

(function start() {
  'use strict';

  // The earliest injection can come before the page has a root element.
  if (!document.documentElement) {
    new MutationObserver((_, obs) => {
      if (document.documentElement) { obs.disconnect(); start(); }
    }).observe(document, { childList: true });
    return;
  }

  // ───────── Settings. Change true/false here, then bump @version above. ─────────
  const CONFIG = {
    hideReelsFromFriends: true, // Instagram: also hide reels posted by people you follow
    hideRelatedVideos: true,    // YouTube: no "up next" list under a video
    hideComments: false,        // YouTube: hide comments too
  };

  const VERSION = '1.0.0';
  const root = document.documentElement;
  const host = location.hostname.replace(/^(www|m|mobile|old|web)\./, '');

  // The launcher page checks for this mark to know the filter is running.
  if (host.endsWith('github.io')) {
    root.setAttribute('data-quiet-version', VERSION);
    return;
  }

  // ───────── Text helpers ─────────
  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();

  // True if any single text node inside `el` is exactly one of `labels`.
  function hasLabel(el, labels) {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      if (labels.has(clean(walk.currentNode.nodeValue).toLowerCase())) return true;
    }
    return false;
  }

  // A visible "Follow" button on a post means you don't follow its author.
  function hasFollowButton(el) {
    return [...el.querySelectorAll('button, [role="button"]')].some((b) =>
      /^\+?\s*follow$/i.test(clean(b.textContent)));
  }

  const PROMOTED = new Set([
    'sponsored', 'promoted', 'ad', 'suggested for you', 'suggested post',
    'suggested posts', 'suggested', 'recommended for you', 'recommended',
  ]);

  // ───────── Per-site rules ─────────
  // redirects: [test(path, url), destination, { soft }]
  //   soft = if the site refuses the destination, carry on with the filtered page.
  // feed: posts stay hidden until checked, so a suggestion never flashes up.
  // reel: single-video pages, where the next video is removed.
  const SITES = {
    'instagram.com': {
      home: '/?variant=following',
      redirects: [
        [(p, u) => p === '/' && u.searchParams.get('variant') !== 'following', '/?variant=following', { soft: true }],
        [(p) => /^\/reels\/?$/.test(p), '/?variant=following'],
        [(p) => /^\/[^/]+\/reels\/?$/.test(p), (p) => p.replace(/reels\/?$/, '')],
      ],
      reel: (p) => (p.match(/^\/(?:[^/]+\/)?reels?\/([\w-]+)/) || [])[1],
      dialogReels: (p) => p.startsWith('/direct/'),
      feed: {
        on: (p) => p === '/',
        posts: 'article',
        bad: (el) => hasLabel(el, PROMOTED) || hasFollowButton(el) ||
          (CONFIG.hideReelsFromFriends && !!el.querySelector('a[href*="/reel/"], a[href*="/reels/"]')),
      },
      css: `
        a[href="/reels/"], a[href="/reels"], a[href$="/reels/"][role="tab"], a[href$="/reels/"]:has(svg) { display: none !important; }
        html[data-quiet-path="/explore/"] main a[href*="/p/"],
        html[data-quiet-path="/explore/"] main a[href*="/reel/"],
        html[data-quiet-path="/explore"] main a[href*="/p/"],
        html[data-quiet-path="/explore"] main a[href*="/reel/"] { display: none !important; }
        html[data-quiet-reel] main a[href*="/reel/"]:has(img) { display: none !important; }
      `,
      extra: hideSuggestedPeople,
    },

    'youtube.com': {
      home: '/feed/subscriptions',
      redirects: [
        [(p) => p === '/', '/feed/subscriptions'],
        // A Short opens as an ordinary video, which has nothing to swipe to.
        [(p) => /^\/shorts\/[\w-]+/.test(p), (p) => '/watch?v=' + p.split('/')[2]],
        [(p) => /^\/shorts\/?$/.test(p), '/feed/subscriptions'],
        [(p) => /^\/feed\/(trending|explore)/.test(p), '/feed/subscriptions'],
        [(p) => /^\/(@[^/]+|c\/[^/]+|channel\/[^/]+)\/shorts/.test(p), (p) => p.replace(/\/shorts.*/, '/videos')],
      ],
      css: `
        ytm-reel-shelf-renderer, ytd-reel-shelf-renderer, ytm-shorts-lockup-view-model,
        ytm-shorts-lockup-view-model-v2 { display: none !important; }
        ytm-rich-section-renderer:has(a[href^="/shorts/"]), ytd-rich-section-renderer:has(a[href^="/shorts/"]),
        ytm-video-with-context-renderer:has(a[href^="/shorts/"]), ytm-rich-item-renderer:has(a[href^="/shorts/"]),
        ytd-rich-item-renderer:has(a[href^="/shorts/"]), ytd-video-renderer:has(a[href^="/shorts/"]),
        ytd-grid-video-renderer:has(a[href^="/shorts/"]), grid-shelf-view-model:has(a[href^="/shorts/"]) { display: none !important; }
        ytm-pivot-bar-item-renderer:has(.pivot-shorts), ytm-pivot-bar-item-renderer:has(.pivot-w2w),
        ytd-guide-entry-renderer:has(a[title="Shorts"]), ytd-mini-guide-entry-renderer[aria-label="Shorts"],
        yt-tab-shape[tab-title="Shorts"] { display: none !important; }
        .ytp-endscreen-content, .ytp-ce-element, .ytp-suggestion-set, .ytp-pause-overlay { display: none !important; }
        ${CONFIG.hideRelatedVideos ? `
        [section-identifier="related-items"], .related-chips-slot-wrapper,
        ytd-watch-next-secondary-results-renderer { display: none !important; }` : ''}
        ${CONFIG.hideComments ? `
        ytd-comments, ytm-comments-entry-point-header-renderer,
        [section-identifier="comments-entry-point"] { display: none !important; }` : ''}
      `,
      extra() {
        const auto = document.querySelector(
          '.ytp-autonav-toggle-button[aria-checked="true"], .ytm-autonav-toggle-button-container[aria-pressed="true"]');
        if (auto && !auto.dataset.quietClicked) { auto.dataset.quietClicked = '1'; auto.click(); }
      },
    },

    'reddit.com': {
      home: '/new/?feed=home',
      redirects: [
        [(p, u) => /^\/(best|hot|top|rising|new)?\/?$/.test(p) && !(p.startsWith('/new') && u.searchParams.get('feed') === 'home'),
          '/new/?feed=home', { soft: true }],
        [(p) => /^\/r\/(popular|all)(\/|$)/.test(p), '/new/?feed=home'],
        [(p) => /^\/(explore|news|answers)(\/|$)/.test(p), '/new/?feed=home'],
      ],
      feed: {
        on: (p) => p === '/' || /^\/new\/?$/.test(p),
        posts: 'shreddit-post',
        bad: (el) => !!el.getAttribute('recommendation-source') || hasLabel(el, PROMOTED) ||
          /because you('ve| have)? (visited|shown|recently)|similar to r\/|popular (near you|on reddit|in your)/i
            .test(clean(el.textContent).slice(0, 400)),
      },
      css: `
        shreddit-ad-post, shreddit-comments-page-ad, shreddit-comment-tree-ad, [promoted], a[href^="/r/popular"],
        a[href^="/r/all"], a[href^="/explore"], [bundlename="right_rail_related"],
        shreddit-gallery-carousel[recommended], pdp-right-rail { display: none !important; }
      `,
    },

    'linkedin.com': {
      home: '/feed/',
      redirects: [],
      feed: {
        on: (p) => /^\/feed\/?$/.test(p),
        posts: '.feed-shared-update-v2, [data-urn^="urn:li:activity"], main article, main [role="listitem"]',
        bad: (el) => hasLabel(el, PROMOTED) || hasFollowButton(el) ||
          /\b(likes|loves|celebrates|supports|commented on|finds) this\b|finds this (insightful|funny)/i
            .test(clean(el.textContent).slice(0, 250)),
      },
      css: `.news-module, #feed-news-module, .feed-follows-module, a[href*="/games/"] { display: none !important; }`,
    },

    'x.com': {
      home: '/home',
      redirects: [
        [(p) => p === '/', '/home', { soft: true }],
        [(p) => /^\/i\/(trending|jf\/)/.test(p), '/home'],
      ],
      feed: {
        on: (p) => p === '/home',
        posts: 'article[data-testid="tweet"]',
        bad: (el) => hasLabel(el, PROMOTED),
        // Until the Following tab is selected, nothing is shown.
        ready() {
          const tabs = [...document.querySelectorAll('[role="tab"]')];
          const tab = tabs.find((t) => /^following$/i.test(clean(t.textContent)));
          if (!tab) return false;
          if (tab.getAttribute('aria-selected') === 'true') return true;
          tab.click();
          return false;
        },
      },
      css: `
        [data-testid="trend"], [aria-label="Timeline: Trending now"], [aria-label="Who to follow"],
        [data-testid="sidebarColumn"] section { display: none !important; }
      `,
    },

    'facebook.com': {
      home: '/?filter=all&sk=h_chr',
      redirects: [
        [(p, u) => (p === '/' || p === '/home.php') && u.searchParams.get('sk') !== 'h_chr', '/?filter=all&sk=h_chr', { soft: true }],
        [(p) => /^\/(reel|reels|watch)\/?$/.test(p) && !/[?&]v=/.test(location.search), '/?filter=all&sk=h_chr'],
      ],
      reel: (p) => (p.match(/^\/reel\/(\d+)/) || [])[1],
      css: `a[href^="/reel/"], a[href^="/reels/"], a[href="/watch/"], [aria-label="Reels"] { display: none !important; }`,
    },

    'tiktok.com': {
      home: null,
      redirects: [],
      reel: (p) => (p.match(/^\/@[^/]+\/video\/(\d+)/) || [])[1],
      closed: (p) => /^\/(foryou|following|explore|friends|live)?\/?$/.test(p) || /^\/[a-z]{2}(-[A-Z]{2})?\/?$/.test(p),
      css: '',
    },
  };
  SITES['twitter.com'] = SITES['x.com'];

  const key = Object.keys(SITES).find((k) => host === k || host.endsWith('.' + k));
  if (!key) return;
  const site = SITES[key];

  // ───────── Styles ─────────
  const style = document.createElement('style');
  const feedSel = site.feed ? site.feed.posts.split(',')
    .map((s) => `html[data-quiet-feed] ${s.trim()}:not([data-quiet="ok"])`).join(',') : '';
  style.textContent = `
    ${site.css}
    ${feedSel ? feedSel + '{ display: none !important; }' : ''}
    html[data-quiet-wait] ${site.feed ? site.feed.posts.split(',')[0] : 'quiet-none'} { display: none !important; }
    [data-quiet="hide"] { display: none !important; }
    #quiet-closed { position: fixed; inset: 0; z-index: 2147483647; display: grid; place-content: center; gap: 16px;
      padding: 32px; text-align: center; background: #e9edf0; color: #17242d; font: 500 19px/1.4 -apple-system, system-ui, sans-serif; }
    #quiet-closed a { color: inherit; }
  `;
  const addStyle = () => { if (!style.isConnected) (document.head || root).appendChild(style); };

  // ───────── Redirects ─────────
  const go = (url) => location.replace(url);

  // Stops a tug of war if a site sends us straight back.
  function allowedToRedirect(dest) {
    let log = [];
    const now = Date.now();
    try {
      log = JSON.parse(sessionStorage.getItem('quiet-redirects') || '[]').filter((r) => now - r.t < 8000);
      if (log.filter((r) => r.d === dest).length >= 2) return false;
      log.push({ d: dest, t: now });
      sessionStorage.setItem('quiet-redirects', JSON.stringify(log));
    } catch (e) { /* storage unavailable: redirect anyway */ }
    return true;
  }

  function closeSite(message) {
    if (document.getElementById('quiet-closed')) return;
    const box = document.createElement('div');
    box.id = 'quiet-closed';
    const text = document.createElement('div');
    text.textContent = message;
    box.appendChild(text);
    if (site.home) {
      const a = document.createElement('a');
      a.href = site.home;
      a.textContent = 'Go to people you follow';
      box.appendChild(a);
    }
    (document.body || root).appendChild(box);
  }

  // ───────── One video at a time ─────────
  let lock = null; // { id, url, video }

  function keepOneVideo(scope) {
    const vids = [...scope.querySelectorAll('video')].filter((v) => !v.closest('[data-quiet="hide"]'));
    if (!vids.length) return;
    if (!lock) lock = { id: null, url: null, video: null };
    if (!lock.video || !lock.video.isConnected) lock.video = vids[0];
    const keep = lock.video;
    const top = keep.getBoundingClientRect().top;
    for (const v of vids) {
      // Side-by-side videos are a carousel in the same post, so those stay.
      if (v === keep || Math.abs(v.getBoundingClientRect().top - top) < 100) continue;
      let branch = v;
      while (branch.parentElement && !branch.parentElement.contains(keep)) branch = branch.parentElement;
      branch.setAttribute('data-quiet', 'hide');
      v.muted = true;
      v.pause();
    }
    // Freeze the swipe-to-next container, including slides that have not loaded yet.
    for (let el = keep.parentElement; el && el !== document.body; el = el.parentElement) {
      const cs = getComputedStyle(el);
      if (cs.scrollSnapType && cs.scrollSnapType !== 'none' && !cs.scrollSnapType.startsWith('x') &&
          /auto|scroll/.test(cs.overflowY) && el.clientHeight > innerHeight * 0.5) {
        el.style.setProperty('overflow-y', 'hidden', 'important');
      }
    }
  }

  // ───────── Instagram "Suggested for you" people rows ─────────
  function hideSuggestedPeople(path) {
    if (path !== '/') return;
    const main = document.querySelector('main');
    if (!main || !main.querySelector('article')) return;
    const labels = new Set(['suggested for you', 'suggestions for you']);
    for (const el of main.querySelectorAll('span, h2, h3, h4')) {
      if (el.childElementCount || !labels.has(clean(el.textContent).toLowerCase())) continue;
      if (el.closest('article, [data-quiet="hide"]')) continue;
      let box = el;
      while (box.parentElement && box.parentElement !== main && !box.parentElement.querySelector('article')) box = box.parentElement;
      if (!box.querySelector('article')) box.setAttribute('data-quiet', 'hide');
    }
  }

  // ───────── Main loop ─────────
  function route() {
    const url = new URL(location.href);
    const path = url.pathname;

    for (const [test, dest, opt] of site.redirects) {
      if (!test(path, url)) continue;
      const to = typeof dest === 'function' ? dest(path) : dest;
      if (allowedToRedirect(to)) { go(to); return null; }
      if (!opt || !opt.soft) { closeSite('This page is switched off.'); return null; }
    }

    if (site.closed && site.closed(path)) { closeSite('This feed is all algorithm, so it stays closed.'); return null; }
    const box = document.getElementById('quiet-closed');
    if (box) box.remove();

    const id = site.reel && site.reel(path);
    if (id) {
      if (!lock || !lock.id) lock = { id, url: location.href, video: null };
      else if (lock.id !== id) { go(lock.url); return null; } // swiped on to another one
    } else if (lock && lock.id) lock = null;

    root.setAttribute('data-quiet-path', path);
    root.toggleAttribute('data-quiet-reel', !!id);
    root.toggleAttribute('data-quiet-feed', !!(site.feed && site.feed.on(path)));
    return { path, id };
  }

  function sweep() {
    addStyle();
    const at = route();
    if (!at) return;

    if (site.feed && site.feed.on(at.path)) {
      if (site.feed.ready) root.toggleAttribute('data-quiet-wait', !site.feed.ready());
      for (const el of document.querySelectorAll(site.feed.posts)) {
        const nested = el.parentElement && el.parentElement.closest(site.feed.posts);
        const verdict = !nested && site.feed.bad(el) ? 'hide' : 'ok';
        if (el.getAttribute('data-quiet') !== verdict) el.setAttribute('data-quiet', verdict);
      }
    } else root.removeAttribute('data-quiet-wait');

    if (at.id) keepOneVideo(document);
    else if (site.dialogReels && site.dialogReels(at.path)) {
      const dialog = [...document.querySelectorAll('[role="dialog"]')].find((d) => d.querySelector('video'));
      if (dialog) keepOneVideo(dialog); else lock = null;
    }
    if (site.extra) site.extra(at.path);
  }

  function safeSweep() {
    try { sweep(); } catch (e) { console.warn('[Quiet]', e); }
  }

  let queued = false;
  function queue() {
    if (queued) return;
    queued = true;
    setTimeout(() => { queued = false; safeSweep(); }, 80);
  }

  safeSweep();
  new MutationObserver(queue).observe(root, { childList: true, subtree: true });
  setInterval(safeSweep, 500); // these sites change address without reloading
})();
