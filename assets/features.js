/* Only the moderated, public columns are available here. Existing Jekyll articles
   stay in the list, even when the spreadsheet is unavailable. */
(() => {
  'use strict';
  const feed = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSp-K7dEzkbFd8mCRpZt8v153iZ9snuVK-HP_d25ze-8MMWoDb8H-Z02ygoZhPGUjFCOfS6ipR-U10i/pub?gid=1470307840&single=true&output=csv';
  const grid = document.getElementById('features');
  const status = document.getElementById('feature-status');
  const {section, name} = grid.dataset;
  const category = {reviews:'Review', interviews:'The Five Spot', throwbacks:'Throwback'}[section];
  const selected = new URLSearchParams(location.search).get('article');
  const fields = ['ID','Date','Section','Title','Byline','Article','Image','Credit','Description'];
  const safe = Tautito.escape;
  const longDate = new Intl.DateTimeFormat('en-NZ', {timeZone:'UTC', day:'numeric', month:'long', year:'numeric'});

  function picture(row, full) {
    // Only request uploaded files from Drive. A private or missing image can fail
    // without leaving a gap or an orphaned credit in the finished article.
    if (!/^https:\/\/drive\.google\.com\//i.test(row.Image)) return '';
    const img = Tautito.image(row.Image, row.Description, 'feature-photo');
    if (!img || !full) return img;
    const credit = row.Credit ? '<figcaption>' + safe(row.Credit) + '</figcaption>' : '';
    return '<figure>' + img + credit + '</figure>';
  }

  // A question can be explicitly labelled or stand on its own line.
  // An answer marked A: stays an answer even when it ends in a question mark.
  function interviewLine(s) {
    const marker = /^(q(?:uestion)?|a(?:nswer)?)\s*(?:\d+\s*)?[:：]\s*/i.exec(s);
    const question = marker ? /^q/i.test(marker[1]) : /\?[”"’']?$/.test(s);
    return {question, text: marker ? s.slice(marker[0].length) : s};
  }

  function paragraphs(text) {
    const blocks = text.replace(/\r\n?/g, '\n').split(/\n[ \t]*\n+/);
    const interview = section === 'interviews';
    const parts = interview ? blocks.flatMap(b => b.split(/\n/)) : blocks;
    return parts.map(s => s.trim()).filter(Boolean).map(s => {
      const part = interview ? interviewLine(s) : {text: s};
      const line = safe(part.text);
      return part.question
        ? '<p class="question"><strong>' + line + '</strong></p>'
        : '<p>' + line + '</p>';
    }).join('');
  }

  function meta(row) {
    const iso = Tautito.dateKey(row.Date);
    const time = iso ? ' <span aria-hidden="true">·</span> <time datetime="' + iso + '">' +
      longDate.format(new Date(iso + 'T00:00:00Z')) + '</time>' : '';
    return '<p class="meta">' + safe(row.Byline) + time + '</p>';
  }

  function card(row) {
    const first = row.Article.split(/\r?\n/)[0];
    const lead = section === 'interviews' ? interviewLine(first.trim()) : {text: first};
    const intro = lead.text;
    const excerpt = intro.length > 180 ? intro.slice(0,177).replace(/\s+\S*$/, '') + '…' : intro;
    const summary = lead.question ? '<strong class="interview-question">' + safe(excerpt) + '</strong>' : safe(excerpt);
    return '<article class="card">' + picture(row, false) + '<div class="content"><h2>' +
      '<a href="?article=' + encodeURIComponent(row.ID) + '">' + safe(row.Title) + '</a></h2>' +
      meta(row) + '<p class="blurb">' + summary + '</p></div></article>';
  }

  function showArticle(row) {
    const back = '<a class="feature-back" href="' + safe(location.pathname) + '">← ' + safe(name) + '</a>';
    document.getElementById('main').innerHTML = '<article class="post feature-story">' +
      back + (row ? meta(row) + picture(row, true) + paragraphs(row.Article)
                  : '<p>This piece is no longer available.</p>') + '</article>';
    if (row) {
      document.querySelector('.heading h1').textContent = row.Title;
      document.title = row.Title + ' | Tautito';
      document.body.classList.add('reading');
    }
  }

  status.textContent = selected ? 'Loading article…' : 'Loading features…';
  Tautito.load(feed, fields).then(rows => {
    const articles = rows.filter(r => r.Section === category && /^f[0-9-]+$/.test(r.ID)
      && r.Title && r.Byline && r.Article).sort((a,b) => b.ID.localeCompare(a.ID));
    if (selected) return showArticle(articles.find(r => r.ID === selected));
    if (articles.length) grid.insertAdjacentHTML('afterbegin', articles.map(card).join(''));
    const empty = grid.querySelector('.empty');
    if (empty && !grid.querySelector('.card')) empty.hidden = false;
    status.remove();
  }).catch(() => {
    status.textContent = 'We couldn’t load the features just now. Please try again shortly.';
    if (selected) {
      const link = document.createElement('a');
      link.href = location.pathname;
      link.textContent = 'Back to ' + name;
      status.append(' ', link);
    }
  });
})();
