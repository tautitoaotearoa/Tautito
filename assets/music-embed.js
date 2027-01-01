/* Players are created only for listings with a valid listening link. */
const TautitoMusic = (() => {
  function player(value) {
    const link = Tautito.webLink(value);
    if (!link) return '';
    const u = new URL(link);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const path = u.pathname.split('/').filter(Boolean);
    let src = '', title = '', height = 152;
    if (host === 'open.spotify.com') {
      const parts = path[0]?.startsWith('intl-') ? path.slice(1) : path;
      if (/^(track|album|playlist|artist|episode|show)$/.test(parts[0]) && /^[A-Za-z0-9]+$/.test(parts[1] || '')) {
        src = 'https://open.spotify.com/embed/' + parts[0] + '/' + parts[1];
        title = 'Spotify player';
      }
    } else if (host === 'youtube.com' || host === 'music.youtube.com' || host === 'youtu.be') {
      const id = host === 'youtu.be' ? path[0] : path[0] === 'watch' ? u.searchParams.get('v') :
        ['shorts', 'embed', 'live'].includes(path[0]) ? path[1] : '';
      if (/^[A-Za-z0-9_-]{11}$/.test(id || '')) {
        src = 'https://www.youtube-nocookie.com/embed/' + id;
        title = 'YouTube player';
        height = 200;
      }
    } else if (host === 'soundcloud.com' && path.length >= 2) {
      src = 'https://w.soundcloud.com/player/?url=' + encodeURIComponent(link) + '&auto_play=false';
      title = 'SoundCloud player';
    } else if (host.endsWith('.bandcamp.com') && ['album','track'].includes(path[0]) && path[1]) {
      return '<div class="music-player bandcamp-player" data-bandcamp="' + Tautito.escape(link) + '">' +
        '' + fallback(link) + '</div>';
    }
    if (!src) return '<div class="music-player">' + fallback(link) + '</div>';
    return '<div class="music-player">' + frame(src, title, height) + fallback(link) + '</div>';
  }
  function fallback(link) {
    return '<a class="music-source" href="' + Tautito.escape(link) + '" target="_blank" rel="noopener noreferrer">Listen on source</a>';
  }
  function frame(src, title, height) {
    return '<iframe src="' + Tautito.escape(src) + '" title="' + Tautito.escape(title) +
      '" loading="lazy" height="' + height + '" width="100%" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>';
  }
  let indexPromise;
  function hydrate(root) {
    const containers = [...root.querySelectorAll('.bandcamp-player[data-bandcamp]')];
    if (!containers.length) return;
    indexPromise ||= fetch('https://raw.githubusercontent.com/tautitoaotearoa/Tautito/main/assets/bandcamp-players.json',
      {credentials:'omit', cache:'no-cache'}).then(r => r.ok ? r.json() : {}).catch(() => ({}));
    indexPromise.then(index => {
      for (const container of containers) {
        const link = new URL(container.dataset.bandcamp);
        link.search = ''; link.hash = '';
        const src = index[link.href];
        const button = container.querySelector('button');
        if (button) button.remove();
        if (!src) continue;
        try {
          const u = new URL(src);
          if (u.protocol !== 'https:' || u.hostname !== 'bandcamp.com' || u.port ||
              !/^\\/EmbeddedPlayer\\/(?:v=\\d+\\/)?(?:album|track)=\\d+(?:\\/|$)/.test(u.pathname)) continue;
          container.insertAdjacentHTML('afterbegin', frame(u.href, 'Bandcamp player', 120));
        } catch { /* Keep the source link. */ }
      }
    });
  }
  return {player, hydrate};
})();
