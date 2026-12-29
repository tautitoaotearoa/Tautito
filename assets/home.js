/* The homepage uses the same moderated public feeds as the features and News pages. */
(() => {
  'use strict';
  const panel = document.querySelector('.home-features');
  if (!panel) return;
  const grid = document.getElementById('home-feature-grid');
  const status = document.getElementById('home-feature-status');
  const root = panel.dataset.root;
  const sections = {
    'Review': {file: 'reviews.html', label: 'Reviews'},
    'The Five Spot': {file: 'interviews.html', label: 'The Five Spot'},
    'Throwback': {file: 'throwbacks.html', label: 'Throwbacks'}
  };
  const samples = new Set(['f4007092971985', 'f4007093233256', 'f4007093713063']);
  // Show the review and throwback examples only until actual features are published.
  const previewIDs = ['f4007092971985', 'f4007093233256'];
  const feed = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSp-K7dEzkbFd8mCRpZt8v153iZ9snuVK-HP_d25ze-8MMWoDb8H-Z02ygoZhPGUjFCOfS6ipR-U10i/pub?gid=1470307840&single=true&output=csv';
  const fields = ['ID','Date','Section','Title','Byline','Article','Image','Credit','Description'];
  const safe = Tautito.escape;
  const dateKey = Tautito.dateKey;
  const longDate = new Intl.DateTimeFormat('en-NZ', {timeZone:'UTC', day:'numeric', month:'long', year:'numeric'});
  function excerpt(row) {
    const text = FeatureFormat.firstText(row.Article, row.Section === 'The Five Spot').replace(/\s+/g, ' ')
      .replace(/^(?:q(?:uestion)?|a(?:nswer)?)\s*(?:\d+\s*)?[:：]\s*/i, '');
    if (text.length <= 135) return text;
    return text.slice(0, 134).replace(/\s+\S*$/, '') + '…';
  }
  function card(row, preview) {
    const category = sections[row.Section];
    const date = dateKey(row.Date);
    const url = safe(root + category.file + '?article=' + encodeURIComponent(row.ID));
    const img = /^https:\/\/drive\.google\.com\//i.test(row.Image)
      ? Tautito.image(row.Image, row.Description || '', 'home-feature-image') : '';
    const figure = img ? '<figure>' + img + (row.Credit ? '<figcaption>' + safe(row.Credit) + '</figcaption>' : '') + '</figure>' : '';
    return '<article class="home-feature"' + (preview ? ' data-nosnippet' : '') + '>' +
      figure + '<div class="home-feature-copy">' +
      '<p class="home-feature-category">' + safe(category.label) + (preview ? ' · Sample' : '') + '</p>' +
      '<h3><a href="' + url + '">' + safe(row.Title) + '</a></h3>' +
      (preview ? '' : '<p class="home-feature-meta">' + safe(row.Byline) + ' · <time datetime="' + date + '">' +
        longDate.format(new Date(date + 'T00:00:00Z')) + '</time></p>' +
        '<p class="home-feature-excerpt">' + safe(excerpt(row)) + '</p>') +
      '<a class="home-feature-read" href="' + url + '" aria-label="Read ' + safe(row.Title) + '">Read ' + (preview ? 'sample' : 'feature') + ' <span aria-hidden="true">→</span></a>' +
      '</div></article>';
  }

  Tautito.load(feed, fields).then(rows => {
    const today = Tautito.nzDay();
    const eligible = rows.filter(r => Object.hasOwn(sections, r.Section) && /^f[0-9-]+$/.test(r.ID) &&
      r.Title && r.Byline && r.Article && dateKey(r.Date) && dateKey(r.Date) <= today)
      .sort((a,b) => dateKey(b.Date).localeCompare(dateKey(a.Date)) ||
        (b.ID.length - a.ID.length) || b.ID.localeCompare(a.ID));
    const seen = new Set();
    const unique = eligible.filter(r => {
      if (seen.has(r.ID)) return false;
      seen.add(r.ID);
      return true;
    });
    const recent = unique.filter(r => !samples.has(r.ID)).slice(0, 2);
    const preview = !recent.length;
    const display = preview ? previewIDs.map(id => unique.find(r => r.ID === id)).filter(Boolean) : recent;
    if (!display.length) {
      status.textContent = 'No features have been published yet.';
      return;
    }
    grid.insertAdjacentHTML('afterbegin', display.map(row => card(row, preview)).join(''));
    status.hidden = true;
  }).catch(() => {
    status.textContent = 'Features couldn’t be loaded just now. Please try again shortly.';
  });

  // The latest news is independent of the feature feed. If unavailable, leave
  // the static News link in place rather than printing stale or unapproved copy.
  const newsPreview = document.getElementById('home-news-preview');
  if (newsPreview) Tautito.recentNews().then(rows => {
    const row = rows[0];
    if (!row) return;
    const date = dateKey(row.Timestamp);
    const url = safe(root + 'news.html?story=' + encodeURIComponent(row.Headline));
    const img = Tautito.image(row['News Image'], '', 'home-feature-image');
    const imageURL = Tautito.webLink(row['News Image']);
    // Identify external image sources, rather than inventing a photographer credit.
    const host = imageURL ? new URL(imageURL).hostname.replace(/^www\./i, '') : '';
    const credit = host && !/^(?:drive|docs)\.google\.com$/i.test(host) && !host.endsWith('.googleusercontent.com')
      ? '<figcaption>Image: ' + safe(host) + '</figcaption>' : '';
    const figure = img ? '<figure>' + img + credit + '</figure>' : '';
    newsPreview.innerHTML = figure + '<div class="home-feature-copy">' +
      '<p class="home-feature-category">News · <time datetime="' + date + '">' +
      safe(longDate.format(new Date(date + 'T00:00:00Z'))) + '</time></p>' +
      '<h3><a href="' + url + '">' + safe(row.Headline) + '</a></h3>' +
      '<a class="home-feature-read" href="' + url + '" aria-label="Read ' + safe(row.Headline) +
      '">Read story <span aria-hidden="true">→</span></a></div>';
  }).catch(() => {
    // Static News link stays available when the news feed is unavailable.
  });
})();

// Load only the available region choices; never render gig listings on the homepage.
(() => {
  const select = document.getElementById('home-gig-region');
  if (!select) return;
  Tautito.upcomingGigs().then(gigs => {
    Tautito.populateGigRegions(select, gigs);
  }).catch(() => {
    // The native form still links to the complete gig guide if the feed is unavailable.
  });
})();
