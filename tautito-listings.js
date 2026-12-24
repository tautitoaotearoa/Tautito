/* Website feeds contain public columns only. Keep the private sheet out of this file. */
const Tautito = (() => {
  function csv(text) {
    let records = [], row = [], cell = '', quoted = false;
    function endRow() {
      row.push(cell.trim());
      if (row.some(Boolean)) records.push(row);
      row = [];
      cell = '';
    }
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === '"') {
        if (quoted && text[i + 1] === '"') { cell += '"'; i++; }
        else quoted = !quoted;
      } else if (c === ',' && !quoted) {
        row.push(cell.trim()); cell = '';
      } else if (!quoted && (c === '\n' || c === '\r')) {
        endRow();
        if (c === '\r' && text[i + 1] === '\n') i++;
      } else cell += c;
    }
    if (quoted) throw new Error('Incomplete listing data');
    endRow();
    const fields = records.shift() || [];
    return {fields, rows: records.map(r => Object.fromEntries(fields.map((k,i) => [k, r[i] || ''])))};
  }

  async function load(url, required) {
    const response = await fetch(url, {credentials:'omit', cache:'no-cache'});
    if (!response.ok) throw new Error('Unable to fetch listings');
    const parsed = csv(await response.text());
    if (!required.every(name => parsed.fields.includes(name))) throw new Error('Unexpected listing format');
    return parsed.rows;
  }

  function dateKey(value) {
    const part = String(value || '').trim().split(/[T ]/)[0];
    const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(part);
    const ymd = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(part);
    if (!dmy && !ymd) return '';
    const [y, m, d] = (ymd ? ymd.slice(1) : dmy.slice(1).reverse()).map(Number);
    const date = new Date(Date.UTC(y, m-1, d));
    if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m-1 || date.getUTCDate() !== d) return '';
    return date.toISOString().slice(0,10);
  }

  function nzDay(offset = 0) {
    const parts = new Intl.DateTimeFormat('en-NZ', {
      timeZone:'Pacific/Auckland', year:'numeric', month:'2-digit', day:'2-digit'
    }).formatToParts(new Date());
    const {year,month,day} = Object.fromEntries(parts.map(p => [p.type,Number(p.value)]));
    return new Date(Date.UTC(year,month-1,day+offset)).toISOString().slice(0,10);
  }
  // Both the homepage region selector and the gig guide use the same public feed.
  const gigFeed = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSp-K7dEzkbFd8mCRpZt8v153iZ9snuVK-HP_d25ze-8MMWoDb8H-Z02ygoZhPGUjFCOfS6ipR-U10i/pub?gid=545011535&single=true&output=csv';
  async function upcomingGigs() {
    const rows = await load(gigFeed, ['Artist / Ensemble name', 'Date', 'Region', 'Gig image']);
    const today = nzDay();
    return rows.filter(r => r['Artist / Ensemble name'] && dateKey(r.Date) >= today)
      .sort((a,b) => (dateKey(a.Date) + (a.Time || '')).localeCompare(dateKey(b.Date) + (b.Time || '')));
  }
  // The News page and homepage use exactly the same moderated public feed and ordering.
  const newsFeed = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSp-K7dEzkbFd8mCRpZt8v153iZ9snuVK-HP_d25ze-8MMWoDb8H-Z02ygoZhPGUjFCOfS6ipR-U10i/pub?output=csv';
  async function recentNews() {
    const rows = await load(newsFeed, ['Timestamp', 'Submission type', 'Headline', 'Text', 'News Image']);
    const cutoff = nzDay(-60);
    return rows.filter(r => r['Submission type'] === 'News' && r.Headline && dateKey(r.Timestamp) >= cutoff)
      .sort((a,b) => dateKey(b.Timestamp).localeCompare(dateKey(a.Timestamp)));
  }
  function gigRegions(gigs) {
    return [...new Set(gigs.map(g => g.Region).filter(Boolean))].sort();
  }
  function populateGigRegions(select, gigs, requested = '') {
    const regions = gigRegions(gigs);
    // Preserve a valid-looking region from a shared URL even when all its gigs expire.
    if (requested && requested.length <= 100 && !/[\u0000-\u001f\u007f]/u.test(requested) && !regions.includes(requested)) {
      regions.push(requested);
      regions.sort();
    }
    regions.forEach(region => select.add(new Option(region, region)));
    if (regions.includes(requested)) select.value = requested;
  }
  const displayDate = value => dateKey(value).split('-').reverse().join('/');
  function webLink(value) {
    const raw = (value || '').trim();
    if (!raw || /\s/.test(raw)) return '';
    if (/^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^https?:\/\//i.test(raw)) return '';
    try {
      const u = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw);
      if (!u.hostname.includes('.') || u.username || u.password) return '';
      return u.href;
    } catch { return ''; }
  }
  function escape(value) {
    const entities = {'&':'&amp;', '<':'&lt;', '>':'&gt;', "'":'&#39;', '"':'&quot;'};
    return String(value ?? '').replace(/[&<>'"]/g, chr => entities[chr]);
  }
  function image(value, alt, kind) {
    const url = webLink(value);
    if (!url) return '';
    const u = new URL(url);
    let src = url, backup = '';
    if (u.hostname === 'drive.google.com' || u.hostname === 'docs.google.com') {
      const id = u.searchParams.get('id') || (u.pathname.match(/\/d\/([\w-]+)/) || [])[1];
      if (!id || !/^[\w-]+$/.test(id)) return '';
      src = 'https://lh3.googleusercontent.com/d/' + id + '=w1000';
      backup = 'https://drive.google.com/thumbnail?id=' + id + '&sz=w1000';
    } else if (u.protocol !== 'https:') return '';
    return '<img class="listing-image ' + kind + '" loading="lazy" decoding="async" referrerpolicy="no-referrer" alt="' +
      escape(alt) + '" data-fallback="' + escape(backup) + '" src="' + escape(src) + '">';
  }
  document.addEventListener('error', event => {
    const img = event.target;
    if (!img.matches?.('img.listing-image')) return;
    const fallback = img.dataset.fallback;
    if (fallback) { delete img.dataset.fallback; img.src = fallback; }
    else img.remove();
  }, true);
  return {load, csv, dateKey, nzDay, displayDate, webLink, escape, image, upcomingGigs, recentNews, gigRegions, populateGigRegions};
})();
