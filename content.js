/* CF Debug Kit — content script.
 * On a submission page: the panel. On a submissions list: a debug link per row.
 * No chrome.* APIs, no storage, no network requests of its own, never submits.
 */
(function () {
  'use strict';
  if (window.__cfdkLoaded) return;
  window.__cfdkLoaded = true;

  var SUB_RE = /\/submission\/(\d+)/;
  /* A local fixture can opt in with <meta name="cfdk-fixture" content="<submission id>">. */
  var fixtureMeta = document.querySelector('meta[name="cfdk-fixture"]');
  /* Fall back to page content, so a submission page whose URL shape we did not
     anticipate (gym, group contest, mirror) still gets the panel. */
  var looksLikeSubmission = !!document.querySelector('.tests-placeholder') &&
    !!document.querySelector('.verdict-rejected, .verdict-accepted');
  var isSubmissionPage = SUB_RE.test(location.pathname) || looksLikeSubmission || !!fixtureMeta;

  /* ------------------------------------------------------------- helpers */

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function submissionId() {
    var m = location.pathname.match(SUB_RE);
    if (m) return m[1];
    return (fixtureMeta && fixtureMeta.content) || '0';
  }
  function problemCode() {
    var link = $('a[href*="/problem/"]');
    var t = link ? link.textContent.replace(/\s+/g, '') : '';
    return /^[A-Za-z0-9]{1,12}$/.test(t) ? t : 'sub' + submissionId();
  }

  /* ------------------------------------------------------------- reading */

  function readVerdict() {
    var node = $('.verdict-rejected') || $('.verdict-accepted') || $('.verdict-other');
    var text = node ? node.textContent.replace(/\s+/g, ' ').trim() : '';
    if (!text) {
      var cells = $$('td');
      for (var i = 0; i < cells.length; i++) {
        var t = cells[i].textContent.replace(/\s+/g, ' ').trim();
        if (/^(Accepted|Wrong answer|Time limit|Runtime error|Memory limit|Presentation error|Idleness|Denial of judgement|Hacked|Compilation error)/i.test(t)) {
          text = t;
          break;
        }
      }
    }
    var m = text.match(/on test\s+(\d+)/i);
    var rejected = !!$('.verdict-rejected') ||
      /^(Wrong answer|Time limit|Runtime error|Memory limit|Presentation error|Idleness|Denial|Hacked|Compilation error)/i.test(text);
    return { text: text, test: m ? parseInt(m[1], 10) : null, rejected: rejected };
  }

  var LANG_TESTS = [
    { key: 'python', re: /\b(Python|PyPy)\b/i },
    { key: 'java', re: /\bJava\b/i },
    { key: 'cpp', re: /(C\+\+|GNU G\+\+|msys2|\bGCC\b)/i }
  ];

  function readLanguage() {
    var cells = $$('td');
    for (var i = 0; i < cells.length; i++) {
      var t = cells[i].textContent.replace(/\s+/g, ' ').trim();
      if (!t || t.length > 80) continue;
      for (var j = 0; j < LANG_TESTS.length; j++) {
        if (LANG_TESTS[j].re.test(t)) return { key: LANG_TESTS[j].key, label: t };
      }
    }
    return { key: null, label: '' };
  }

  function realBoxes() {
    return $$('.tests-placeholder .roundbox').filter(function (b) {
      return !b.classList.contains('testResultBoxPrototype');
    });
  }

  /* Clicking Codeforces' own "Click to see test details" link reads data the
     page already offers the user. It is not a submission. */
  function loadTestDetails() {
    return new Promise(function (resolve, reject) {
      if (realBoxes().length) return resolve(realBoxes());
      var link = $('a.click-to-view-tests');
      if (!link) return reject(new Error('This page has no "Click to see test details" link.'));
      var holder = $('.tests-placeholder') || document.body;
      var settled = false;
      var obs = new MutationObserver(function () {
        if (settled) return;
        if (realBoxes().length) { settled = true; obs.disconnect(); resolve(realBoxes()); }
      });
      obs.observe(holder, { childList: true, subtree: true });
      setTimeout(function () {
        if (settled) return;
        settled = true;
        obs.disconnect();
        if (realBoxes().length) resolve(realBoxes());
        else reject(new Error('Test details did not appear within 12 seconds.'));
      }, 12000);
      link.click();
    });
  }

  function readFile(box, cls) {
    var pre = box.querySelector('pre.' + cls);
    if (!pre) return null;
    var holder = pre.closest ? pre.closest('.file') : null;
    if (holder && window.getComputedStyle(holder).display === 'none') return null;
    return pre.textContent;
  }

  /* Codeforces renders the submitted source as one <li> per line, with a
     non-breaking space in blank lines. Reading textContent alone would join
     every line, so the list items are the reliable source of newlines. */
  function readSource() {
    var pre = document.querySelector('#program-source-text');
    if (!pre) return null;
    var lines = pre.querySelectorAll('li');
    var out;
    if (lines.length) {
      out = Array.prototype.map.call(lines, function (li) {
        return li.textContent.replace(/\u00a0/g, ' ').replace(/\s+$/, '');
      });
    } else {
      out = pre.textContent.replace(/\u00a0/g, ' ').split('\n').map(function (l) { return l.replace(/\s+$/, ''); });
    }
    while (out.length && out[out.length - 1] === '') out.pop();
    return out.length ? out.join('\n') + '\n' : null;
  }

  function buildCase(data, lang) {
    var src = readSource();
    return {
      tool: 'cf-debug-kit',
      version: 1,
      created: new Date().toISOString(),
      problem: problemCode(),
      submission: submissionId(),
      test: data.test,
      verdict: data.verdict || '',
      language: lang.key || '',
      language_label: lang.label || '',
      source: src || '',
      input: data.input || '',
      input_truncated: !!truncation(data.input).cut,
      answer: data.answer || '',
      answer_truncated: !!truncation(data.answer).cut
    };
  }

  function minimizerRow(data, lang) {
    var wrap = el('div', 'cfdk-minimizer');
    var btn = el('button', 'cfdk-btn', 'Send to the minimizer');
    var src = readSource();
    var hint = el('span', 'cfdk-hint',
      'Saves your code and this test as cfmin-case.json for the minimizer on your PC.');
    if (!src) {
      btn.disabled = true;
      hint.textContent = 'Your source is not on this page, so there is nothing to send.';
    }
    if (truncation(data.input).cut) {
      hint.textContent = 'This input is cut off, so the minimizer will ask for the full one.';
    }
    btn.addEventListener('click', function () {
      download('cfmin-case.json', JSON.stringify(buildCase(data, lang), null, 2));
    });
    wrap.appendChild(btn);
    wrap.appendChild(hint);
    return wrap;
  }

  function readBox(box) {
    var testNode = box.querySelector('.test');
    var verdictNode = box.querySelector('.verdict');
    var timeNode = box.querySelector('.timeConsumed');
    var memNode = box.querySelector('.memoryConsumed');
    return {
      test: testNode ? testNode.textContent.trim() : '?',
      verdict: verdictNode ? verdictNode.textContent.trim() : '',
      time: timeNode ? timeNode.textContent.trim() : '',
      memory: memNode ? memNode.textContent.trim() : '',
      input: readFile(box, 'input'),
      output: readFile(box, 'output'),
      answer: readFile(box, 'answer'),
      checker: readFile(box, 'checkerComment'),
      failing: !!box.querySelector('.verdict_type.error')
    };
  }

  /* Codeforces cuts the shown test data at roughly 400 characters and adds no
     ellipsis: the text just stops mid-line. Complete blocks end with a newline.
     These are the signals we can actually observe on the page. */
  function truncation(text) {
    var reasons = [];
    if (!text) return { cut: false, reasons: reasons };
    var lines = text.split('\n');
    if (text.length > 150 && !/\n$/.test(text)) {
      reasons.push('the text stops mid-line with no trailing newline');
    }
    if (text.length >= 380) {
      reasons.push('length is at Codeforces\' ~400-character display cutoff');
    }
    var first = (lines[0] || '').trim();
    if (/^\d{1,7}$/.test(first) && lines.length > 20) {
      var declared = parseInt(first, 10);
      var shown = lines.filter(function (l) { return l.trim() !== ''; }).length - 1;
      if (declared > 2 * shown) {
        reasons.push('the input declares ' + declared + ' items but only ' + shown + ' are shown');
      }
    }
    return { cut: reasons.length > 0, reasons: reasons };
  }

  /* --------------------------------------------------- submissions list */
  /* Codeforces turns the submission id in a list into a source popup: the
     anchor has href="#", so the full submission page is never opened. This
     adds one link per row of the user's own submissions that goes straight
     there, and the same link inside the popup. */

  function currentHandle() {
    var link = document.querySelector('.lang-chooser a[href^="/profile/"]');
    var href = link ? link.getAttribute('href') : '';
    var m = href.match(/^\/profile\/([^\/?#]+)/);
    return m ? m[1] : null;
  }

  function submissionUrl(row, id) {
    var a = row.querySelector('a[href*="/problem/"]');
    var href = a ? a.getAttribute('href') : '';
    if (!href || !id) return null;
    var base = href.replace(/\/problem\/.*$/, '');
    if (!/^\/(contest\/\d+|gym\/\d+|group\/[^\/]+\/contest\/\d+)$/.test(base)) return null;
    return base + '/submission/' + id;
  }

  function debugLink(url) {
    var a = el('a', 'cfdk-rowlink', 'debug');
    a.href = url + '#cfdk';
    a.title = 'Open the full submission page with CF Debug Kit';
    /* Codeforces opens its popup from a click handler higher up; keep it out. */
    a.addEventListener('click', function (ev) { ev.stopPropagation(); }, true);
    return a;
  }

  function addListLinks() {
    var links = $$('table.status-frame-datatable a.view-source[submissionid]');
    if (!links.length) return;
    var me = currentHandle();
    links.forEach(function (link) {
      var row = link.closest ? link.closest('tr') : null;
      if (!row || row.querySelector('.cfdk-rowlink')) return;
      if (me) {
        var author = row.querySelector('td a[href^="/profile/"]');
        var handle = author ? (author.getAttribute('href') || '').replace('/profile/', '') : '';
        if (handle !== me) return;
      }
      var url = submissionUrl(row, link.getAttribute('submissionid'));
      if (!url) return;
      link.parentNode.insertBefore(debugLink(url), link.nextSibling);
    });
  }

  /* The popup opens on the same click, so wait for its header and add the
     link there too. Nothing else in the popup is touched. */
  function watchSourcePopup() {
    document.addEventListener('click', function (ev) {
      var t = ev.target;
      if (!t || !t.closest || !t.closest('a.view-source')) return;
      var tries = 0;
      var timer = setInterval(function () {
        var header = document.querySelector('#facebox .source-popup-header');
        var direct = header && header.querySelector('a[title="Direct Link"]');
        if (direct) {
          clearInterval(timer);
          if (header.querySelector('.cfdk-rowlink')) return;
          header.appendChild(document.createTextNode(' '));
          header.appendChild(debugLink(direct.getAttribute('href')));
        } else if (++tries > 20) {
          clearInterval(timer);
        }
      }, 100);
    }, true);
  }

  /* ---------------------------------------------------------------- diff */

  function tokenize(s) {
    if (!s) return [];
    return s.trim().split(/\s+/).filter(function (t) { return t.length > 0; });
  }

  function firstDiff(a, b) {
    var n = Math.min(a.length, b.length);
    for (var i = 0; i < n; i++) if (a[i] !== b[i]) return i;
    return a.length === b.length ? -1 : n;
  }

  function diffRow(label, tokens, idx, markCls) {
    var row = el('div', 'cfdk-diffrow');
    row.appendChild(el('span', 'cfdk-difflabel', label));
    var pre = el('pre', 'cfdk-diffpre');
    var start = Math.max(0, idx - 12);
    var end = Math.min(tokens.length, idx + 13);
    if (start > 0) pre.appendChild(el('span', 'cfdk-gap', '\u2026 '));
    for (var i = start; i < end; i++) {
      pre.appendChild(el('span', i === idx ? markCls : '', tokens[i] === undefined ? '(nothing)' : tokens[i]));
      pre.appendChild(document.createTextNode(' '));
    }
    if (end < tokens.length) pre.appendChild(el('span', 'cfdk-gap', '\u2026'));
    row.appendChild(pre);
    return row;
  }

  /* ------------------------------------------------------------------- ui */

  function copyText(text, btn) {
    var label = btn.textContent;
    var ok = function () {
      btn.textContent = 'Copied';
      setTimeout(function () { btn.textContent = label; }, 1200);
    };
    var fallback = function () {
      var ta = el('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); ok(); } catch (e) { btn.textContent = 'Copy failed'; }
      ta.remove();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(ok, fallback);
    } else {
      fallback();
    }
  }

  function download(name, text) {
    var blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = el('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  }

  function fileBlock(name, text, baseName, ext) {
    var wrap = el('div', 'cfdk-file');
    var head = el('div', 'cfdk-filehead');
    head.appendChild(el('span', 'cfdk-filename', name));
    var info = truncation(text);
    if (info.cut) {
      var badge = el('span', 'cfdk-badge', 'cut off');
      badge.title = 'Codeforces sends only about 400 characters of a long test.';
      head.appendChild(badge);
    }
    var actions = el('span', 'cfdk-fileactions');
    var copyBtn = el('button', 'cfdk-btn cfdk-btn-ghost', 'Copy');
    copyBtn.addEventListener('click', function () { copyText(text, copyBtn); });
    actions.appendChild(copyBtn);
    var dlBtn = el('button', 'cfdk-btn cfdk-btn-ghost', 'Download ' + ext);
    dlBtn.addEventListener('click', function () {
      download(baseName + (info.cut ? '.PARTIAL' : '') + ext, text);
    });
    actions.appendChild(dlBtn);
    head.appendChild(actions);
    wrap.appendChild(head);
    var pre = el('pre', 'cfdk-pre');
    pre.textContent = text;
    wrap.appendChild(pre);
    return wrap;
  }

  function render(panelBody, data, lang) {
    panelBody.textContent = '';

    var meta = el('div', 'cfdk-meta');
    meta.appendChild(el('span', 'cfdk-chip', 'test ' + data.test));
    if (data.verdict) meta.appendChild(el('span', 'cfdk-chip cfdk-chip-bad', data.verdict));
    if (data.time) meta.appendChild(el('span', 'cfdk-hint', data.time + ' ms'));
    if (data.memory) meta.appendChild(el('span', 'cfdk-hint', data.memory + ' KB'));
    panelBody.appendChild(meta);

    var mine = data.output == null ? null : tokenize(data.output);
    var jury = data.answer == null ? null : tokenize(data.answer);
    var idx = (mine && jury) ? firstDiff(mine, jury) : -1;

    if (mine && jury && idx >= 0 && mine.length === 0) {
      var empty = el('div', 'cfdk-verdictline');
      empty.appendChild(document.createTextNode('Your code printed nothing. The answer starts with '));
      empty.appendChild(el('span', 'cfdk-mark-good', jury[0]));
      empty.appendChild(document.createTextNode('.'));
      panelBody.appendChild(empty);
    } else if (mine && jury && idx >= 0 && jury.length === 0) {
      panelBody.appendChild(el('div', 'cfdk-verdictline', 'The answer is empty, but your code printed something.'));
    } else if (mine && jury && idx >= 0) {
      var line = el('div', 'cfdk-verdictline');
      line.appendChild(document.createTextNode('Wrong at token ' + (idx + 1) + ' of ' + jury.length + ': '));
      line.appendChild(el('span', 'cfdk-mark-bad', mine[idx]));
      line.appendChild(document.createTextNode(' instead of '));
      line.appendChild(el('span', 'cfdk-mark-good', jury[idx]));
      panelBody.appendChild(line);

      var diff = el('div', 'cfdk-diff');
      diff.appendChild(diffRow('answer', jury, idx, 'cfdk-mark-good'));
      diff.appendChild(diffRow('yours', mine, idx, 'cfdk-mark-bad'));
      panelBody.appendChild(diff);
    } else if (mine && jury) {
      panelBody.appendChild(el('div', 'cfdk-verdictline', 'The tokens match, so the difference is not in the text.'));
    } else {
      panelBody.appendChild(el('div', 'cfdk-verdictline',
        'Codeforces sent no ' + (data.output == null ? 'output from your code' : 'answer') + ' for this verdict.'));
    }

    if (data.checker) {
      var cc = el('div', 'cfdk-checker');
      cc.appendChild(el('strong', null, 'Checker: '));
      cc.appendChild(document.createTextNode(data.checker.trim()));
      panelBody.appendChild(cc);
    }

    panelBody.appendChild(minimizerRow(data, lang));
    /* Test hook: lets the fixture and the repo's checks build the same export. */
    window.__cfdkBuildCase = function () { return buildCase(data, lang); };

    var base = 'cf-' + problemCode() + '-test' + data.test;
    if (data.input != null) panelBody.appendChild(fileBlock('Input', data.input, base + '-input', '.in'));
    if (data.answer != null) panelBody.appendChild(fileBlock('The right answer', data.answer, base + '-answer', '.out'));
    if (data.output != null) panelBody.appendChild(fileBlock('What your code printed', data.output, base + '-yours', '.out'));
    if (data.input == null && data.answer == null) {
      panelBody.appendChild(el('div', 'cfdk-note', 'This verdict carries no test data, for example a compilation error.'));
    }

    panelBody.appendChild(el('div', 'cfdk-hint cfdk-footer',
      'Reads this page only. Stores nothing, sends nothing, never submits.'));
  }

  function mount(verdict, lang) {
    var panel = el('section', 'cfdk-panel');
    var head = el('div', 'cfdk-head');
    head.appendChild(el('span', 'cfdk-title', 'CF Debug Kit'));
    head.appendChild(el('span', 'cfdk-sub', verdict.text || 'failed submission'));
    var toggle = el('button', 'cfdk-btn cfdk-btn-ghost cfdk-toggle', 'Hide');
    head.appendChild(toggle);
    panel.appendChild(head);

    var body = el('div', 'cfdk-body');
    panel.appendChild(body);

    var loadRow = el('div', 'cfdk-loadrow');
    var loadBtn = el('button', 'cfdk-btn', 'Load the failing test');
    loadRow.appendChild(loadBtn);
    loadRow.appendChild(el('span', 'cfdk-hint', 'Clicks Codeforces\' own "test details" link. No submission is made.'));
    body.appendChild(loadRow);

    var out = el('div', 'cfdk-out');
    body.appendChild(out);

    toggle.addEventListener('click', function () {
      var hidden = panel.classList.toggle('cfdk-collapsed');
      toggle.textContent = hidden ? 'Show' : 'Hide';
    });

    function renderFromBoxes(boxes) {
      var parsed = boxes.map(readBox);
      var failing = parsed.filter(function (b) { return b.failing; });
      var data = failing.length ? failing[failing.length - 1] : parsed[parsed.length - 1];
      if (!data) throw new Error('Codeforces returned no test boxes.');
      if (loadRow.parentNode) loadRow.remove();
      render(out, data, lang);
    }

    loadBtn.addEventListener('click', function () {
      loadBtn.disabled = true;
      loadBtn.textContent = 'Loading...';
      loadTestDetails().then(renderFromBoxes).catch(function (err) {
        loadBtn.disabled = false;
        loadBtn.textContent = 'Try again';
        out.textContent = '';
        out.appendChild(el('div', 'cfdk-note cfdk-note-bad', err.message));
      });
    });

    var anchor = $('.tests-placeholder');
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(panel, anchor);
    else (($('#pageContent') || document.body)).appendChild(panel);

    /* If the test details are already on the page (the user clicked
       Codeforces' link themselves), render them straight away. */
    if (realBoxes().length) {
      try { renderFromBoxes(realBoxes()); } catch (e) { /* keep the button */ }
    }
    return panel;
  }

  function init() {
    if (!isSubmissionPage) {
      addListLinks();
      watchSourcePopup();
      return;
    }
    var verdict = readVerdict();
    if (!verdict.rejected) return;
    var panel = mount(verdict, readLanguage());
    if (document.documentElement.getAttribute('data-cfdk-autoload') === '1' || location.hash === '#cfdk') {
      var btn = $('.cfdk-loadrow .cfdk-btn', panel);
      if (btn) setTimeout(function () { btn.click(); }, 300);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
