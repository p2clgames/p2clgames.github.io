// Builds privacy.html and terms.html from src/<page>/<lang>.md.
//   node tools/build.js
// Edit the Markdown, run this, commit both the .md and the .html.
// Versions: a page whose text sits in dated folders (src/<page>/YYYY-MM-DD/<lang>.md) gets a date
// menu at the top right; the newest date is shown by default, ?v=YYYY-MM-DD opens an older one.
// A new version = a new dated folder; never edit an old one.
// Markdown kept small on purpose: # ## ### headings, - and 1. lists, ---, **bold**, [text](url),
// bare URLs and emails. Every other line is its own paragraph.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const LANGS = [
  { code: 'en', label: 'English' },
  { code: 'ko', label: '한국어' },
  { code: 'ja', label: '日本語' },
];
const PAGES = ['privacy', 'terms'];
const UI = {
  en: { privacy: 'Privacy Policy', terms: 'Terms of Service', language: 'Language', version: 'Effective date', current: '(current)' },
  ko: { privacy: '개인정보 처리 방침', terms: '이용약관', language: '언어', version: '시행일', current: '(현재)' },
  ja: { privacy: 'プライバシーポリシー', terms: '利用規約', language: '言語', version: '施行日', current: '（現行）' },
};

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function inline(s) {
  const links = [];
  const keep = (html) => `\u0000${links.push(html) - 1}\u0000`;
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_, t, u) => keep(`<a href="${esc(u)}" rel="noopener">${esc(t)}</a>`));
  s = s.replace(/https?:\/\/[^\s<>()]+[^\s<>().,]/g, (u) => keep(`<a href="${esc(u)}" rel="noopener">${esc(u)}</a>`));
  s = s.replace(/[\w.+-]+@[\w-]+\.[\w.]*\w/g, (m) => keep(`<a href="mailto:${m}">${m}</a>`));
  s = esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => links[i]);
}

function render(md) {
  const lines = md.replace(/\r/g, '').split('\n');
  const out = [];
  let title = '';
  for (let i = 0; i < lines.length; ) {
    const line = lines[i].trim();
    let m;
    if (!line) { i++; continue; }
    if ((m = line.match(/^(#{1,3}) (.*)$/))) {
      if (m[1] === '#') title = m[2];
      else out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`);
      i++;
    } else if (line === '---') {
      out.push('<hr>');
      i++;
    } else if (/^(- |\d+\. )/.test(line)) {
      const ordered = /^\d/.test(line);
      const re = ordered ? /^\d+\. (.*)$/ : /^- (.*)$/;
      const items = [];
      while (i < lines.length && (m = lines[i].trim().match(re))) { items.push(`<li>${inline(m[1])}</li>`); i++; }
      const tag = ordered ? 'ol' : 'ul';
      out.push(`<${tag}>${items.join('')}</${tag}>`);
    } else if (/^\*\*[^*]+\*\*$/.test(line)) {
      out.push(`<p class="label">${inline(line)}</p>`);
      i++;
    } else {
      out.push(`<p>${inline(line)}</p>`);
      i++;
    }
  }
  return { title, body: out.join('\n') };
}

// dated folders, newest first; [''] when the page has one undated version
function versions(page) {
  const dates = fs.readdirSync(path.join(ROOT, 'src', page), { withFileTypes: true })
    .filter((e) => e.isDirectory() && /^\d{4}-\d{2}-\d{2}$/.test(e.name)).map((e) => e.name).sort().reverse();
  return dates.length ? dates : [''];
}

function build(page) {
  const dates = versions(page);
  const docs = dates.flatMap((v) => LANGS.map(({ code }) => ({ code, v, ...render(fs.readFileSync(path.join(ROOT, 'src', page, v, `${code}.md`), 'utf8')) })));
  const titles = Object.fromEntries(docs.filter((d) => d.v === dates[0]).map((d) => [d.code, d.title]));
  const options = LANGS.map(({ code, label }) => `<option value="${code}">${label}</option>`).join('');
  const dateMenu = dates.length < 2 ? '' : `<label class="lang"><span class="sr">${UI.en.version}</span>
<select id="ver" aria-label="${UI.en.version} / ${UI.ko.version} / ${UI.ja.version}">${dates.map((v) => `<option value="${v}">${v}</option>`).join('')}</select>
</label>
`;
  const articles = docs.map((d) => `<article lang="${d.code}"${d.v ? ` data-v="${d.v}"` : ''}${d.code === 'en' && d.v === dates[0] ? '' : ' hidden'}>
<h1>${inline(d.title)}</h1>
${d.body}
<nav class="links">${PAGES.map((p) => `<a href="${p}.html?lang=${d.code}"${p === page ? ' aria-current="page"' : ''}>${UI[d.code][p]}</a>`).join('')}</nav>
</article>`).join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titles.en)}</title>
<link rel="stylesheet" href="legal.css">
</head>
<body>
<header>
<a class="brand" href="https://p2clgames.com/">P2CLGames</a>
<span class="menus">
${dateMenu}<label class="lang"><span class="sr">${UI.en.language}</span>
<select id="lang" aria-label="Language / 언어 / 言語">${options}</select>
</label>
</span>
</header>
<main>
${articles}
</main>
<footer>© P2CLGames · <a href="mailto:p2clgames@p2clgames.com">p2clgames@p2clgames.com</a></footer>
<script>
(function () {
  var titles = ${JSON.stringify(titles)};
  var dates = ${JSON.stringify(dates)};
  var ui = ${JSON.stringify(Object.fromEntries(LANGS.map(({ code }) => [code, { version: UI[code].version, current: UI[code].current }])))};
  var select = document.getElementById('lang');
  var ver = document.getElementById('ver');
  var lang = 'en', v = dates[0];
  function show(code, date) {
    if (!titles[code]) code = 'en';
    if (dates.indexOf(date) < 0) date = dates[0];
    lang = code; v = date;
    document.querySelectorAll('article').forEach(function (a) { a.hidden = a.lang !== code || (a.dataset.v || '') !== date; });
    document.documentElement.lang = code;
    document.title = titles[code];
    select.value = code;
    if (ver) {
      ver.setAttribute('aria-label', ui[code].version);
      Array.prototype.forEach.call(ver.options, function (o, i) { o.textContent = ui[code].version + ' ' + o.value + (i ? '' : ' ' + ui[code].current); });
      ver.value = date;
    }
  }
  function remember() {
    var url = new URL(location.href);
    url.searchParams.set('lang', lang);
    if (v !== dates[0]) url.searchParams.set('v', v); else url.searchParams.delete('v');
    history.replaceState(null, '', url);
  }
  var saved = null;
  try { saved = localStorage.getItem('p2cl-legal-lang'); } catch (e) {}
  var q = new URLSearchParams(location.search);
  show(q.get('lang') || saved || 'en', q.get('v') || dates[0]);
  select.addEventListener('change', function () {
    show(select.value, v);
    try { localStorage.setItem('p2cl-legal-lang', lang); } catch (e) {}
    remember();
  });
  if (ver) ver.addEventListener('change', function () { show(lang, ver.value); remember(); });
})();
</script>
</body>
</html>
`;
}

for (const page of PAGES) {
  fs.writeFileSync(path.join(ROOT, `${page}.html`), build(page));
  console.log(`${page}.html`);
}
