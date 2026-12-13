// The two <meta> tags every FastKiwi scrapbook / document page carries right after <meta charset>: a Content-Security-Policy and a referrer policy.
// What the pages really do (tests/qa.mjs fails on any CSP violation): scripts and styles from fastkiwi.app only (style="" attributes are
// used throughout, so styles keep 'unsafe-inline'); images, fonts, media and the same-origin catalog from fastkiwi.app (data: for tiny inline
// images); the release lookups of site.js (api.github.com), the game-requests list (raw.githubusercontent.com) and the one submit POST of the
// game forms (docs.google.com); no frames, plugins or other origins. A meta CSP cannot carry frame-ancestors, report-uri or sandbox.
// Not covered: instawords/ (written by sync.yml from another repository), the tafqit/ and other redirect stubs, and tools/ (its own policy).
export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "media-src 'self'",
  "connect-src 'self' https://api.github.com https://raw.githubusercontent.com https://docs.google.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'"
].join('; ');
export const REFERRER = 'strict-origin-when-cross-origin';
export const HEAD_META = `<meta http-equiv="Content-Security-Policy" content="${CSP}">\n<meta name="referrer" content="${REFERRER}">`;
/** Pages that do not get them (paths from the site root). */
export const EXEMPT = path => /^(instawords|tafqit|tools)\//.test(path) || ['en/index.html', 'instafind/index.html', 'remember-me/index.html', 'local-ai-chat/index.html'].includes(path);
