// ==UserScript==
// @name         Quiet
// @description  Social media without the algorithm: following-only feeds, no reels, no shorts, no suggestions.
// @version      1.3.0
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
// @inject-into  auto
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

  const VERSION = '1.3.0';
  const root = document.documentElement;
  const host = location.hostname.replace(/^(www|m|mobile|old|web)\./, '');

  // The launcher page checks for this mark to know the filter is running.
  if (host.endsWith('github.io')) {
    root.setAttribute('data-quiet-version', VERSION);
    return;
  }

  // ───────── Instagram: take ads out of the data before the page draws it ─────────
  // Needs to run inside the page. If Safari only allows the isolated mode, the on-screen rules below still apply.
  if (host === 'instagram.com') cleanInstagramData();

  function cleanInstagramData() {
    const FEED = 'xdt_api__v1__feed__timeline__connection';
    const INJECTED = ['xdt_injected_story_units', 'xdt_injected_reels_units'];

    const isAd = (n) => !!(n.ad || (n.media && (n.media.ad_id || n.media.is_sponsored || n.media.product_type === 'ad')));
    const isSuggested = (n) => !!(n.suggested_users || n.explore_story);
    const isReel = (n) => CONFIG.hideReelsFromFriends && !!n.media && n.media.product_type === 'clips';

    function walk(o, depth) {
      if (!o || typeof o !== 'object' || depth > 16) return;
      if (Array.isArray(o)) { for (const x of o) walk(x, depth + 1); return; }
      for (const k of INJECTED) if (o[k] && Array.isArray(o[k].ad_media_items)) o[k].ad_media_items = [];
      const feed = o[FEED];
      if (feed && Array.isArray(feed.edges) && feed.edges.length) {
        const nodes = feed.edges.filter((e) => e && e.node);
        const keep = feed.edges.filter((e) => !e || !e.node || !(isAd(e.node) || isSuggested(e.node) || isReel(e.node)));
        // Instagram stops loading after an empty batch, so leave one behind; the page rules hide it.
        feed.edges = keep.length ? keep : [(nodes.find((e) => !isAd(e.node)) || feed.edges[0])];
      }
      for (const k in o) if (o[k] && typeof o[k] === 'object') walk(o[k], depth + 1);
    }
    const tidy = (o) => { try { walk(o, 0); } catch (e) { /* leave the data as it was */ } return o; };

    const parse = JSON.parse;
    JSON.parse = function (text) {
      const out = parse.apply(this, arguments);
      return typeof text === 'string' && /xdt_injected_|feed__timeline__connection/.test(text) ? tidy(out) : out;
    };
    const json = Response.prototype.json;
    Response.prototype.json = function () { return json.apply(this, arguments).then(tidy); };
  }

  // ───────── Text helpers ─────────
  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();

  // True if any single text node inside `el` is exactly one of `labels`.
  function hasLabel(el, labels) {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      if (labels.has(clean(walk.currentNode.nodeValue).toLowerCase())) return true;
    }
    // Labels split into separate letters, or only given to screen readers.
    for (const x of el.querySelectorAll('span, a, h2, h3, h4, [aria-label]')) {
      if (labels.has(clean(x.getAttribute('aria-label')).toLowerCase())) return true;
      if (x.childElementCount && x.textContent.length < 24 && labels.has(clean(x.textContent).toLowerCase())) return true;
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

  // Anything that marks Instagram's row of stories.
  const STORIES = 'a[href*="/stories/"], [aria-label^="Story by" i], [aria-label*="story" i][role="button"], ' +
    '[data-pagelet*="story" i], [role="button"] canvas, button canvas';

  // ───────── Per-site rules ─────────
  // redirects: [test(path, url), destination, { soft }]
  //   soft = if the site refuses the destination, carry on with the filtered page.
  // feed: posts stay hidden until checked, so a suggestion never flashes up.
  // reel: single-video pages, where the next video is removed.
  const SITES = {
    'instagram.com': {
      home: '/?variant=following',
      redirects: [
        [(p) => /^\/reels\/?$/.test(p), '/?variant=following'],
        [(p) => /^\/[^/]+\/reels\/?$/.test(p), (p) => p.replace(/reels\/?$/, '')],
      ],
      reel: (p) => (p.match(/^\/(?:[^/]+\/)?reels?\/([\w-]+)/) || [])[1],
      overlayReels: (p) => p.startsWith('/direct/'), // reels that open on top of a chat
      feed: {
        on: (p) => p === '/' && !storiesView(),
        posts: 'article',
        bad: (el) => hasLabel(el, PROMOTED) || hasFollowButton(el) ||
          !!el.querySelector('a[href*="facebook.com/ads/"], a[href*="/ads/about"]') ||
          (CONFIG.hideReelsFromFriends && !!el.querySelector('a[href*="/reel/"], a[href*="/reels/"]')),
      },
      css: `
        a[href="/reels/"], a[href="/reels"], a[href$="/reels/"][role="tab"], a[href$="/reels/"]:has(svg) { display: none !important; }
        html[data-quiet-path="/explore/"] main a[href*="/p/"],
        html[data-quiet-path="/explore/"] main a[href*="/reel/"],
        html[data-quiet-path="/explore"] main a[href*="/p/"],
        html[data-quiet-path="/explore"] main a[href*="/reel/"] { display: none !important; }
        /* Stories screen: posts keep their space (so Instagram stops loading more) but can't be seen. */
        html[data-quiet-stories] article { visibility: hidden !important; }
        html[data-quiet-stories="locked"], html[data-quiet-stories="locked"] body { overflow: hidden !important; height: 100dvh !important; }
        main[data-quiet-end] { position: relative !important; }
        main[data-quiet-end="cut"] { max-height: var(--quiet-end) !important; height: var(--quiet-end) !important; min-height: 0 !important; overflow: clip !important; }
        main[data-quiet-end="soft"] { padding-bottom: 240px !important; }
        main[data-quiet-end]::after { content: "You’re all caught up"; position: absolute; left: 0; right: 0; bottom: 0; height: 240px; z-index: 2;
          display: grid; place-content: start center; padding-top: 56px; box-sizing: border-box; text-align: center;
          background: var(--quiet-bg, Canvas); color: var(--quiet-ink, CanvasText); font: 600 18px/1.4 -apple-system, system-ui, sans-serif; }
        #quiet-skip { position: fixed; inset: 0; z-index: 2147483646; display: grid; place-content: center; padding: 32px; text-align: center;
          background: #10181e; color: #e4ebef; font: 500 17px/1.4 -apple-system, system-ui, sans-serif; }
        #quiet-bar { position: fixed; left: 50%; transform: translateX(-50%); bottom: calc(68px + env(safe-area-inset-bottom)); z-index: 90;
          display: flex; padding: 4px; border-radius: 99px; background: #17242d; box-shadow: 0 2px 12px #0005; }
        #quiet-bar a { padding: 10px 20px; border-radius: 99px; color: #e9edf0; text-decoration: none; font: 600 15px/1.3 -apple-system, system-ui, sans-serif; }
        #quiet-bar a[aria-current] { background: #e9edf0; color: #17242d; }
        html[data-quiet-reel] main a[href*="/reel/"]:has(img) { display: none !important; }
      `,
      extra(path) { hideSuggestedPeople(path); storiesBar(path); caughtUp(path); skipStoryAds(path); },
      // Instagram's feed stops loading if posts have no height, so hidden ones keep a sliver.
      hideStyle: 'visibility: hidden !important; height: 1px !important; min-height: 1px !important; overflow: hidden !important; margin: 0 !important; padding: 0 !important; border: 0 !important;',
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
    ${feedSel ? feedSel + (site.hideStyle ? '{ visibility: hidden !important; }' : '{ display: none !important; }') : ''}
    html[data-quiet-wait] ${site.feed ? site.feed.posts.split(',')[0] : 'quiet-none'} { display: none !important; }
    [data-quiet="hide"] { display: none !important; }
    ${site.hideStyle ? `article[data-quiet="hide"] { display: block !important; ${site.hideStyle} } article[data-quiet="hide"] * { visibility: hidden !important; }` : ''}
    [data-quiet-blank], [data-quiet-blank] * { visibility: hidden !important; }
    html[data-quiet-viewer] [aria-label*="next reel" i], html[data-quiet-viewer] [aria-label*="previous reel" i] { display: none !important; }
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
  // While a reel fills the screen, vertical swipes do nothing, whatever the page is built from.
  let lock = null; // { id, url, video, pins }

  const area = (v) => {
    const b = v.getBoundingClientRect();
    return Math.max(0, Math.min(b.bottom, innerHeight) - Math.max(b.top, 0)) *
      Math.max(0, Math.min(b.right, innerWidth) - Math.max(b.left, 0));
  };
  const fillsScreen = (v) => {
    const b = v.getBoundingClientRect();
    return b.height >= innerHeight * 0.55 && (b.width >= innerWidth * 0.7 || innerWidth > 700);
  };

  function unlock() {
    lock = null;
    root.removeAttribute('data-quiet-viewer');
    document.querySelectorAll('[data-quiet-blank]').forEach((el) => el.removeAttribute('data-quiet-blank'));
  }

  // The reel being watched is the one covering most of the screen when it opens.
  function watchOne(vids) {
    if (!lock) lock = { id: null, url: null, video: null, pins: null };
    root.setAttribute('data-quiet-viewer', '');
    // Until the first touch the page may still be moving the reel into place, so keep checking.
    if (!lock.pins || !lock.video || !lock.video.isConnected) {
      document.querySelectorAll('[data-quiet-blank]').forEach((el) => el.removeAttribute('data-quiet-blank'));
      lock.video = vids.filter((v) => area(v) > 0).sort((a, b) => area(b) - area(a))[0] || null;
    }
    const keep = lock.video;
    if (!keep) return;
    const top = keep.getBoundingClientRect().top;
    for (const v of vids) {
      // Side-by-side videos are a carousel in the same post, so those stay.
      if (v === keep || v.contains(keep) || !fillsScreen(v)) continue;
      if (Math.abs(v.getBoundingClientRect().top - top) < 100) continue;
      let branch = v;
      while (branch.parentElement && !branch.parentElement.contains(keep)) branch = branch.parentElement;
      branch.setAttribute('data-quiet-blank', '');
      v.muted = true;
      v.pause();
    }
    for (let el = keep; el; el = el.parentElement) el.removeAttribute('data-quiet-blank');
  }

  function updateViewer(at) {
    if (at.id) {
      if (/\/comments\/?$/.test(at.path)) { root.removeAttribute('data-quiet-viewer'); return; }
      watchOne([...document.querySelectorAll('video')]);
    } else if (site.overlayReels && site.overlayReels(at.path)) {
      const vids = [...document.querySelectorAll('video')].filter(fillsScreen);
      if (vids.some((v) => area(v) > 0)) watchOne(vids); else unlock();
    } else if (lock) unlock();
  }

  const viewing = () => !!lock && root.hasAttribute('data-quiet-viewer');

  // Comments, share sheets and text boxes still scroll: anything scrollable that holds no video.
  function scrollsOnItsOwn(target) {
    let el = target instanceof Element ? target : target && target.parentElement;
    for (; el && el !== document.body && el !== root; el = el.parentElement) {
      if (el.querySelector('video') || el.tagName === 'VIDEO') return false;
      if (el.getAttribute('role') === 'dialog' || el.tagName === 'TEXTAREA') return true;
      const cs = getComputedStyle(el);
      if (/auto|scroll/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 4 && !/^(y|both)/.test(cs.scrollSnapType)) return true;
    }
    return false;
  }

  function holdPosition() {
    if (!lock || lock.pins || !lock.video) return;
    lock.pins = new Map();
    for (let el = lock.video.parentElement; el; el = el.parentElement) lock.pins.set(el, el.scrollTop);
  }

  if (site.reel) {
    const opts = { capture: true, passive: false };
    let from = null; // { x, y, block }
    const stop = (e) => { if (e.cancelable) e.preventDefault(); e.stopImmediatePropagation(); };

    addEventListener('touchstart', (e) => {
      safeSweep(); // a reel may have opened a moment ago
      from = null;
      if (!viewing() || e.touches.length !== 1) return;
      holdPosition();
      if (scrollsOnItsOwn(e.target)) return;
      from = { x: e.touches[0].clientX, y: e.touches[0].clientY, block: null };
    }, opts);

    addEventListener('touchmove', (e) => {
      if (!from || !viewing()) return;
      if (from.block === null) {
        const dx = Math.abs(e.touches[0].clientX - from.x), dy = Math.abs(e.touches[0].clientY - from.y);
        if (dx + dy === 0) return;
        from.block = dx < dy * 1.5; // clearly sideways moves stay: carousels, the seek bar
      }
      if (from.block) stop(e);
    }, opts);

    addEventListener('pointermove', (e) => {
      if (from && from.block && e.pointerType === 'touch' && viewing()) e.stopImmediatePropagation();
    }, opts);

    // After a blocked swipe, the page never hears that a swipe finished.
    addEventListener('touchend', (e) => { if (from && from.block) stop(e); from = null; }, opts);

    addEventListener('wheel', (e) => {
      if (viewing() && Math.abs(e.deltaY) > Math.abs(e.deltaX) && !scrollsOnItsOwn(e.target)) { holdPosition(); stop(e); }
    }, opts);

    addEventListener('keydown', (e) => {
      if (viewing() && /^(ArrowUp|ArrowDown|PageUp|PageDown)$/.test(e.key) && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) stop(e);
    }, opts);

    // Backstop: if something still scrolls the viewer, put it back.
    addEventListener('scroll', (e) => {
      if (!viewing() || !lock.pins) return;
      const el = e.target === document ? document.scrollingElement : e.target;
      const at = lock.pins.get(el);
      if (at !== undefined && Math.abs(el.scrollTop - at) > 2) el.scrollTo({ top: at, left: el.scrollLeft, behavior: 'instant' });
    }, opts);
    addEventListener('resize', () => { if (lock) lock.pins = null; });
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
      // Stop before reaching anything that also holds posts or the stories row.
      const keep = 'article, ' + STORIES;
      let box = el;
      while (box.parentElement && box.parentElement !== main && !box.parentElement.querySelector(keep)) box = box.parentElement;
      if (!box.querySelector(keep)) box.setAttribute('data-quiet', 'hide');
    }
  }

  // ───────── Instagram stories ─────────
  // Instagram's home has stories but ranked posts; its Following page has the right posts.
  // So home shows only stories, and a small bar switches between the two.
  const wantPosts = 'quiet-want-posts';
  let postsHere = false; // Instagram dropped "variant=following" from the address

  function storiesView() {
    if (location.pathname !== '/') return false;
    if (new URLSearchParams(location.search).get('variant') === 'following') return false;
    try {
      if (Date.now() - Number(sessionStorage.getItem(wantPosts) || 0) < 15000) postsHere = true;
    } catch (e) { /* storage unavailable */ }
    return !postsHere;
  }

  function storiesBar(path) {
    const stories = storiesView();
    const main = document.querySelector('main');
    const ready = !!main && !!main.querySelector('article, ' + STORIES) && !document.querySelector('input[type="password"]');
    if (stories) root.setAttribute('data-quiet-stories', ready && main.querySelector('article') ? 'locked' : 'on');
    else root.removeAttribute('data-quiet-stories');

    let bar = document.getElementById('quiet-bar');
    // No bar needed if Instagram already shows stories above the Following posts.
    const wanted = path === '/' && ready && (stories || !main.querySelector(STORIES)) && !document.querySelector('[role="dialog"]');
    if (!wanted) { if (bar) bar.remove(); return; }
    if (!bar) {
      bar = document.createElement('nav');
      bar.id = 'quiet-bar';
      bar.setAttribute('aria-label', 'Quiet');
      for (const [name, href] of [['Stories', '/'], ['Posts', '/?variant=following']]) {
        const a = document.createElement('a');
        a.textContent = name;
        a.href = href;
        a.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          try {
            if (name === 'Posts') sessionStorage.setItem(wantPosts, Date.now());
            else sessionStorage.removeItem(wantPosts);
          } catch (err) { /* storage unavailable */ }
          location.assign(href);
        });
        bar.appendChild(a);
      }
      document.body.appendChild(bar);
    }
    [...bar.children].forEach((a, i) => a.toggleAttribute('aria-current', (i === 0) === stories));
  }

  // ───────── Instagram "You're all caught up" ─────────
  // Ends the page where Instagram's own marker sits, so the suggestions after it are never reached or loaded.
  const END = new Set(["you're all caught up", "you\u2019re all caught up", "you've completely caught up",
    "you\u2019ve completely caught up", 'suggested posts']);
  let idle = null; // { last, since } while nothing new is loading

  function caughtUp(path) {
    const main = document.querySelector('main');
    if (!main) return;
    const clear = () => { main.removeAttribute('data-quiet-end'); main.style.removeProperty('--quiet-end'); idle = null; };
    const articles = path === '/' && !storiesView() ? main.querySelectorAll('article') : [];
    if (!articles.length) { if (main.hasAttribute('data-quiet-end')) clear(); return; }

    let mark = [...main.querySelectorAll('img[src*="illo-confirm-refresh"]')].find((x) => !x.closest('article'));
    if (!mark) {
      mark = [...main.querySelectorAll('span, h2, h3, h4, div')].find((x) =>
        x.childElementCount === 0 && END.has(clean(x.textContent).toLowerCase()) && !x.closest('article'));
    }
    const paint = () => {
      const cs = getComputedStyle(document.body);
      if (!/^rgba\(.*, 0\)$|transparent/.test(cs.backgroundColor)) main.style.setProperty('--quiet-bg', cs.backgroundColor);
      main.style.setProperty('--quiet-ink', cs.color);
    };

    if (mark) {
      let box = mark;
      while (box.parentElement && box.parentElement !== main && !box.parentElement.querySelector('article')) box = box.parentElement;
      const end = Math.round(box.getBoundingClientRect().top - main.getBoundingClientRect().top + 240);
      if (Math.abs(end - parseFloat(main.style.getPropertyValue('--quiet-end') || 0)) > 4) main.style.setProperty('--quiet-end', end + 'px');
      if (main.getAttribute('data-quiet-end') !== 'cut') { paint(); main.setAttribute('data-quiet-end', 'cut'); }
      return;
    }
    if (main.getAttribute('data-quiet-end') === 'cut') return; // marker scrolled out of the page's memory

    // No marker: if we're at the bottom and nothing has loaded for a while, that is the end too.
    const last = articles[articles.length - 1];
    if (main.getAttribute('data-quiet-end') === 'soft') { if (idle && idle.last !== last) clear(); return; }
    const loading = [...main.querySelectorAll('[role="progressbar"], [data-visualcompletion="loading-state"]')]
      .some((x) => !x.closest('article') && x.getBoundingClientRect().height > 0);
    if (loading || last.getBoundingClientRect().bottom > innerHeight + 100) { idle = null; return; }
    if (!idle || idle.last !== last) { idle = { last, since: Date.now() }; return; }
    if (Date.now() - idle.since > 4000) { paint(); main.setAttribute('data-quiet-end', 'soft'); }
  }

  // ───────── Instagram story ads ─────────
  // Backup for any ad or suggestion that still gets into the story viewer: cover it, silence it, move on.
  let firstStory = null; // whose story you opened yourself
  let skip = null;       // { tries, next, muted }

  function onScreen(el) {
    const b = el.getBoundingClientRect();
    if (!b.width || !b.height) return false;
    const x = (b.left + b.right) / 2, y = (b.top + b.bottom) / 2;
    const side = innerWidth > 700 ? innerWidth * 0.3 : 0; // wide screens preview the neighbouring stories
    return x > side && x < innerWidth - side && y > 0 && y < innerHeight;
  }

  function storyIsAd(who) {
    for (const el of document.querySelectorAll('span, a, h2, h3, div')) {
      if (el.textContent.length > 24 || el.closest('#quiet-skip')) continue;
      if (PROMOTED.has(clean(el.textContent).toLowerCase()) && onScreen(el)) return true;
    }
    // Someone you don't follow, appearing after the story you opened.
    return who !== firstStory && [...document.querySelectorAll('button, [role="button"]')]
      .some((b) => /^follow$/i.test(clean(b.textContent)) && onScreen(b));
  }

  function nextStory(attempt) {
    const arrow = [...document.querySelectorAll('[aria-label="Next" i]')].find((x) => x.getBoundingClientRect().width);
    if (arrow && attempt % 3 === 0) {
      (arrow.closest('button, [role="button"]') || arrow).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      return;
    }
    if (attempt % 3 !== 2) {
      const x = innerWidth * 0.9, y = innerHeight * 0.45;
      const el = document.elementsFromPoint(x, y).find((n) => !n.closest('#quiet-skip'));
      if (el && !el.closest('a[href]')) { // never press the ad's own link
        const o = { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerType: 'touch', isPrimary: true };
        for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
          el.dispatchEvent(new (t.startsWith('pointer') ? PointerEvent : MouseEvent)(t, o));
        }
        return;
      }
    }
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39, bubbles: true }));
  }

  function skipStoryAds(path) {
    const at = path.match(/^\/stories\/([^/]+)/);
    let cover = document.getElementById('quiet-skip');
    if (!at) firstStory = null; else if (!firstStory) firstStory = at[1];
    if (!at || !storyIsAd(at[1])) {
      if (skip) for (const v of skip.muted) if (v.isConnected) v.muted = false;
      skip = null;
      if (cover) cover.remove();
      return;
    }
    if (!skip) skip = { tries: 0, next: 0, muted: new Set() };
    if (!cover) {
      cover = document.createElement('div');
      cover.id = 'quiet-skip';
      cover.textContent = 'Skipping an ad';
      document.body.appendChild(cover);
    }
    document.querySelectorAll('video, audio').forEach((v) => { if (!v.muted) { skip.muted.add(v); v.muted = true; } });
    if (Date.now() < skip.next) return;
    if (skip.tries >= 9) { // couldn't move on by itself: keep it covered, let your tap through
      cover.textContent = 'Tap the right side to skip this ad';
      cover.style.pointerEvents = 'none';
      return;
    }
    nextStory(skip.tries++);
    setTimeout(safeSweep, 620);
    skip.next = Date.now() + 600; // long enough for the slide, so a friend's story isn't skipped too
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
      if (!lock || !lock.id) { unlock(); lock = { id, url: location.href, video: null, pins: null }; }
      else if (lock.id !== id) { go(lock.url); return null; } // swiped on to another one
    } else if (lock && lock.id) unlock();

    root.setAttribute('data-quiet-path', path);
    root.toggleAttribute('data-quiet-reel', !!id);
    if (key === 'instagram.com' && !root.hasAttribute('data-quiet-stories') && storiesView()) root.setAttribute('data-quiet-stories', 'on');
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

    if (site.reel) updateViewer(at);
    if (site.extra) site.extra(at.path);
  }

  function safeSweep() {
    try { sweep(); } catch (e) { console.warn('[Quiet]', e); }
  }

  let queued = false;
  function queue() {
    if (queued) return;
    queued = true;
    const run = () => { queued = false; safeSweep(); };
    // Stories are checked before the next frame, so an ad doesn't flash up first.
    if (location.pathname.startsWith('/stories/')) requestAnimationFrame(run); else setTimeout(run, 80);
  }

  safeSweep();
  new MutationObserver(queue).observe(root, { childList: true, subtree: true });
  setInterval(safeSweep, 500); // these sites change address without reloading
})();
