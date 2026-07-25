/**
 * Normalize pasted YouTube / Vimeo / direct video URLs into a playable embed or file URL.
 */
export function resolveVideoPlayback(rawUrl: string): {
  kind: 'youtube' | 'vimeo' | 'file' | 'unknown';
  embedUrl: string | null;
  src: string;
} {
  const cleaned = rawUrl
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .replace(/\s+/g, '');

  if (!cleaned) {
    return { kind: 'unknown', embedUrl: null, src: '' };
  }

  // Bare YouTube video id
  if (/^[\w-]{11}$/.test(cleaned)) {
    return {
      kind: 'youtube',
      embedUrl: `https://www.youtube.com/embed/${cleaned}?rel=0`,
      src: cleaned,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(cleaned.startsWith('http') ? cleaned : `https://${cleaned}`);
  } catch {
    return { kind: 'unknown', embedUrl: null, src: cleaned };
  }

  const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
  const path = parsed.pathname;

  const youtubeHosts = new Set([
    'youtube.com',
    'm.youtube.com',
    'music.youtube.com',
    'youtube-nocookie.com',
    'youtu.be',
  ]);

  if (youtubeHosts.has(host) || host.endsWith('.youtube.com')) {
    let id: string | null = null;

    if (host === 'youtu.be') {
      id = path.split('/').filter(Boolean)[0] ?? null;
    } else if (parsed.searchParams.get('v')) {
      id = parsed.searchParams.get('v');
    } else {
      const match = path.match(/\/(embed|shorts|live|v)\/([^/?&#]+)/i);
      id = match?.[2] ?? null;
    }

    if (id) {
      id = id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 11);
    }

    if (id && id.length >= 6) {
      return {
        kind: 'youtube',
        embedUrl: `https://www.youtube.com/embed/${id}?rel=0`,
        src: cleaned,
      };
    }
  }

  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const id = path.split('/').filter(Boolean).find((part) => /^\d+$/.test(part));
    if (id) {
      return {
        kind: 'vimeo',
        embedUrl: `https://player.vimeo.com/video/${id}`,
        src: cleaned,
      };
    }
  }

  if (/\.(mp4|webm|ogg)(\?|$)/i.test(path) || /\.(mp4|webm|ogg)(\?|$)/i.test(cleaned)) {
    return { kind: 'file', embedUrl: null, src: cleaned };
  }

  return { kind: 'unknown', embedUrl: null, src: cleaned };
}
