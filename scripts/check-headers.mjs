// Checks the live server applies the .htaccess rules. Usage: npm run check:headers -- https://staging.example.com/
const base = process.argv[2];
if (!base) { console.error('Usage: npm run check:headers -- <site URL>'); process.exit(2); }

const expect = [
    ['x-robots-tag', /noindex/],
    ['x-content-type-options', /nosniff/],
    ['referrer-policy', /./],
    ['x-frame-options', /./],
    ['permissions-policy', /./],
    ['content-security-policy', /default-src 'self'/]
];
let failed = 0;
const check = (label, ok, detail = '') => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + label + (detail ? ' (' + detail + ')' : '')); };

const page = await fetch(new URL('index.php', base), { headers: { 'Accept-Encoding': 'gzip, br' } });
expect.forEach(([name, re]) => check(name, re.test(page.headers.get(name) || ''), page.headers.get(name) || 'missing'));
check('html no-cache', /no-cache/.test(page.headers.get('cache-control') || ''), page.headers.get('cache-control') || 'missing');

const css = await fetch(new URL('assets/css/app.min.css', base), { headers: { 'Accept-Encoding': 'gzip, br' } });
check('css compressed', /gzip|br/.test(css.headers.get('content-encoding') || ''), css.headers.get('content-encoding') || 'none');
check('css long cache', /max-age=31536000/.test(css.headers.get('cache-control') || ''), css.headers.get('cache-control') || 'missing');

const robots = await fetch(new URL('robots.txt', base));
check('robots.txt', robots.ok && /Disallow:\s*\//.test(await robots.text()), String(robots.status));
process.exit(failed ? 1 : 0);
