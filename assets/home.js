/* All imagery and titles come from the moderated public feeds used on the
   corresponding pages. The six tiles and brand-mark fallbacks work without JS. */
(() => {
  'use strict';
  const sections = {
    'The Five Spot': 'interviews',
    'Review': 'reviews',
    'Throwback': 'throwbacks'
  };
  const samples = new Set(['f4007092971985', 'f4007093233256', 'f4007093713063']);
  const featureFeed = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSp-K7dEzkbFd8mCRpZt8v153iZ9snuVK-HP_d25ze-8MMWoDb8H-Z02ygoZhPGUjFCOfS6ipR-U10i/pub?gid=1470307840&single=true&output=csv';
  const releaseFeed = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSp-K7dEzkbFd8mCRpZt8v153iZ9snuVK-HP_d25ze-8MMWoDb8H-Z02ygoZhPGUjFCOfS6ipR-U10i/pub?gid=1683360976&single=true&output=csv';
  const dateKey = Tautito.dateKey;

  function sourceCredit(value) {
    const url = Tautito.webLink(value);
    if (!url) return '';
    const host = new URL(url).hostname.replace(/^www\./i, '');
    return /^(?:drive|docs)\.google\.com$/i.test(host) || host.endsWith('.googleusercontent.com')
      ? '' : 'Image: ' + host;
  }
  function populateTile(id, {title, image, credit, article, story, sample = false}) {
    const tile = document.getElementById('tile-' + id);
    if (!tile) return;
    const headline = tile.querySelector('.home-tile-title');
    headline.textContent = (sample ? 'Sample · ' : '') + title;
    headline.hidden = !title;
    if (sample) tile.setAttribute('data-nosnippet', '');
    const link = new URL(tile.href);
    if (article) link.searchParams.set('article', article);
    if (story) link.searchParams.set('story', story);
    tile.href = link.href;

    setTileImage(tile, image, credit);
  }

  function setTileImage(tile, image, credit) {
    // Tautito.image validates URLs, transforms Drive links and retries failed
    // Drive thumbnails. When it removes an unavailable image, the CSS brand
    // mark remains in place and the credit is hidden.
    const media = tile.querySelector('.home-tile-media');
    const html = Tautito.image(image, '', 'home-tile-image');
    if (html) {
      const template = document.createElement('template');
      template.innerHTML = html;
      const img = template.content.querySelector('img');
      if (img) {
        img.loading = 'eager';
        media.replaceChildren(img);
        const caption = tile.querySelector('.home-tile-credit');
        caption.textContent = credit || sourceCredit(image);
        caption.hidden = !caption.textContent;
        caption.title = caption.textContent;
      }
    }
  }

  Tautito.load(featureFeed, ['ID','Date','Section','Title','Byline','Article','Image','Credit','Description'])
    .then(rows => {
      const today = Tautito.nzDay();
      const eligible = rows.filter(r => Object.hasOwn(sections, r.Section) && /^f[0-9-]+$/.test(r.ID) &&
        r.Title && r.Byline && r.Article && dateKey(r.Date) && dateKey(r.Date) <= today)
        .sort((a,b) => dateKey(b.Date).localeCompare(dateKey(a.Date)) ||
          (b.ID.length - a.ID.length) || b.ID.localeCompare(a.ID));
      for (const [category, id] of Object.entries(sections)) {
        const matching = eligible.filter(r => r.Section === category);
        const row = matching.find(r => !samples.has(r.ID)) || matching.find(r => samples.has(r.ID));
        if (!row) continue;
        populateTile(id, {
          title: row.Title, article: row.ID, sample: samples.has(row.ID),
          image: /^https:\/\/drive\.google\.com\//i.test(row.Image) ? row.Image : '',
          credit: row.Credit
        });
      }
    }).catch(() => { /* Keep the permanent section links and brand fallbacks. */ });

  // Match the release page's 60-day rule and ordering, including upcoming releases.
  Tautito.load(releaseFeed, ['Artist','Album / track title','Release date','Album image'])
    .then(rows => {
      const cutoff = Tautito.nzDay(-60);
      const row = rows.filter(r => r.Artist && r['Album / track title'] && dateKey(r['Release date']) >= cutoff)
        .sort((a,b) => dateKey(b['Release date']).localeCompare(dateKey(a['Release date'])))[0];
      if (row) populateTile('releases', {title: row.Artist + ' — ' + row['Album / track title'], image: row['Album image']});
    }).catch(() => { /* The New Releases link remains available. */ });

  Tautito.recentNews().then(rows => {
    const row = rows[0];
    if (row) populateTile('news', {title: row.Headline, story: row.Headline, image: row['News Image']});
  }).catch(() => { /* The News link remains available. */ });

  // Use the nearest upcoming gig with a usable photo as the tile artwork,
  // without adding actual gig listings to the homepage. The same feed still
  // supplies the region selector; the native form works if it is unavailable.
  const select = document.getElementById('home-gig-region');
  const gigTile = document.getElementById('tile-gigs');
  if (select && gigTile) Tautito.upcomingGigs().then(gigs => {
    Tautito.populateGigRegions(select, gigs);
    const pictured = gigs.find(row => Tautito.image(row['Gig image'], '', 'home-tile-image'));
    if (pictured) setTileImage(gigTile, pictured['Gig image']);
  }).catch(() => { /* The branded fallback and all-regions link remain. */ });
})();
