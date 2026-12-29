/* The small, deliberately restricted feature-writing language. No raw HTML,
   arbitrary embeds or external image hosts are accepted from submissions. */
const FeatureFormat = (() => {
  'use strict';
  const safe = Tautito.escape;
  const videoID = /^[A-Za-z0-9_-]{11}$/;
  const driveID = /^[A-Za-z0-9_-]{10,200}$/;

  function httpsURL(raw) {
    try {
      const u = new URL(String(raw).trim());
      return u.protocol === 'https:' && !u.username && !u.password && !u.port ? u : null;
    } catch { return null; }
  }

  function youtubeId(raw) {
    const u = httpsURL(raw);
    if (!u) return '';
    const host = u.hostname.toLowerCase();
    let id = '';
    if (host === 'youtu.be' || host === 'www.youtu.be') {
      id = u.pathname.match(/^\/([\w-]+)\/?$/)?.[1] || '';
    } else if (['youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com','youtube-nocookie.com'].includes(host)) {
      if (u.pathname === '/watch') id = u.searchParams.get('v') || '';
      else id = u.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]+)\/?$/)?.[1] || '';
    }
    return videoID.test(id) ? id : '';
  }

  function imageId(raw) {
    const u = httpsURL(raw);
    if (!u || u.hostname !== 'drive.google.com') return '';
    const id = u.pathname.match(/^\/file\/d\/([\w-]+)(?:\/view|\/preview)?\/?$/)?.[1] ||
      (['/open','/uc','/thumbnail'].includes(u.pathname) ? u.searchParams.get('id') : '');
    return driveID.test(id || '') ? id : '';
  }

  const videoURL = id => 'https://www.youtube.com/watch?v=' + id;
  const imageURL = id => 'https://drive.google.com/file/d/' + id + '/view';
  // Process the text tokens before outputting any markup. Everything else is escaped.
  function inline(text, plain = false) {
    const re = /\*\*\*([^*\n]+)\*\*\*|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*/g;
    let out = '', last = 0;
    const literal = plain ? s => s : safe;
    for (const m of String(text).matchAll(re)) {
      out += literal(text.slice(last, m.index));
      const value = literal(m[1] || m[2] || m[3]);
      out += plain ? value : m[1] ? '<strong><em>' + value + '</em></strong>' :
        m[2] ? '<strong>' + value + '</strong>' : '<em>' + value + '</em>';
      last = m.index + m[0].length;
    }
    return out + literal(text.slice(last));
  }

  // Formatting commands are recognised on their own line, even without blank lines.
  function blocks(text, interview = false) {
    const result = [], buffer = [];
    const flush = () => {
      if (!buffer.length) return;
      const p = buffer.splice(0).join('\n').trim();
      if (p) result.push({kind:'paragraph', text:p});
    };
    for (const raw of String(text || '').replace(/\r\n?/g, '\n').split('\n')) {
      const line = raw.trim();
      if (!line) { flush(); continue; }
      const heading = /^(#{2,3})[ \t]+(.+)$/.exec(line);
      const image = /^!\[([^\]\n]*)\]\((https:\/\/[^\s()]+)\)$/.exec(line);
      const img = image && imageId(image[2]);
      const video = youtubeId(line);
      if (heading) {
        flush(); result.push({kind:'heading',level:heading[1].length,text:heading[2].trim()});
      } else if (img) {
        flush(); result.push({kind:'image',id:img,text:image[1].trim()});
      } else if (video) {
        flush(); result.push({kind:'video',id:video});
      } else {
        buffer.push(raw);
        if (interview) flush();
      }
    }
    flush();
    return result;
  }

  function interviewLine(s) {
    const marker = /^(q(?:uestion)?|a(?:nswer)?)\s*(?:\d+\s*)?[:：]\s*/i.exec(s);
    const question = marker ? /^q/i.test(marker[1]) : /\?[”"’']?$/.test(s);
    return {question, text: marker ? s.slice(marker[0].length) : s};
  }

  function render(text, {interview = false, preview = false} = {}) {
    return blocks(text, interview).map(b => {
      if (b.kind === 'heading') return '<h' + b.level + '>' + inline(b.text) + '</h' + b.level + '>';
      if (b.kind === 'image') {
        if (preview) return '<div class="feature-preview-media"><strong>Image</strong>' +
          (b.text ? '<p>' + safe(b.text) + '</p>' : '') + '</div>';
        const img = Tautito.image(imageURL(b.id), b.text, 'feature-photo');
        return img ? '<figure class="feature-inline-image">' + img +
          (b.text ? '<figcaption>' + safe(b.text) + '</figcaption>' : '') + '</figure>' : '';
      }
      if (b.kind === 'video') {
        if (preview) return '<div class="feature-preview-media"><strong>YouTube video</strong><p>Video appears here when published.</p></div>';
        return '<figure class="feature-video"><div class="feature-video-frame">' +
          '<button type="button" data-feature-video="' + b.id + '">▶ Play YouTube video</button></div>' +
          '<figcaption><a href="' + videoURL(b.id) + '" target="_blank" rel="noopener noreferrer">Watch on YouTube ↗</a></figcaption></figure>';
      }
      const p = interview ? interviewLine(b.text) : {text:b.text,question:false};
      const content = inline(p.text);
      return p.question ? '<p class="question"><strong>' + content + '</strong></p>' : '<p>' + content + '</p>';
    }).join('');
  }

  function firstText(text, interview = false) {
    const parts = blocks(text, interview);
    const first = parts.find(b => b.kind === 'paragraph') || parts.find(b => b.kind === 'heading');
    return first ? inline(first.text, true) : '';
  }
  function plainText(text) {
    return blocks(text).filter(b => b.kind === 'paragraph' || b.kind === 'heading')
      .map(b => inline(b.text, true)).join(' ').replace(/\s+/g, ' ').trim();
  }

  function enableVideos(container) {
    container.addEventListener('click', event => {
      const button = event.target.closest?.('button[data-feature-video]');
      if (!button || !container.contains(button)) return;
      const id = button.dataset.featureVideo;
      if (!videoID.test(id || '')) return;
      // The third-party player loads only after the reader chooses to play it.
      const player = document.createElement('iframe');
      player.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1';
      player.title = 'YouTube video';
      player.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      player.allowFullscreen = true;
      player.referrerPolicy = 'strict-origin-when-cross-origin';
      button.replaceWith(player);
      player.focus();
    });
  }

  return {render, firstText, plainText, interviewLine, youtubeId, imageId, videoURL, imageURL, enableVideos};
})();
