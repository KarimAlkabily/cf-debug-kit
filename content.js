/* CF Debug Kit — content script.
 * Runs on Codeforces submission pages only.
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
  if (!SUB_RE.test(location.pathname) && !looksLikeSubmission && !fixtureMeta) return;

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
      'Downloads cfmin-case.json with your code, this test and the answer, for the local tool.');
    if (!src) {
      btn.disabled = true;
      hint.textContent = 'The submitted source is not on this page, so there is nothing to send.';
    }
    if (truncation(data.input).cut) {
      hint.textContent = 'The input here is cut short, so the case is marked as truncated and the tool will ask for the full input.';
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

  /* ------------------------------------------------------------ echo code */

  var ECHO = {
    cpp: function (start, chunk) {
      return '#include <bits/stdc++.h>\n' +
        'using namespace std;\n' +
        'int main() {\n' +
        '    ios::sync_with_stdio(false);\n' +
        '    cin.tie(nullptr);\n' +
        '    string s((istreambuf_iterator<char>(cin)), istreambuf_iterator<char>());\n' +
        '    const size_t START = ' + start + ', CHUNK = ' + chunk + ';\n' +
        '    if (START < s.size()) cout.write(s.data() + START, min(CHUNK, s.size() - START));\n' +
        '    cout.flush();\n' +
        '    return 0;\n' +
        '}\n';
    },
    python: function (start, chunk) {
      return 'import sys\n' +
        's = sys.stdin.buffer.read().decode("utf-8", "replace")\n' +
        'START, CHUNK = ' + start + ', ' + chunk + '\n' +
        'sys.stdout.write(s[START:START + CHUNK])\n';
    },
    java: function (start, chunk) {
      return 'import java.io.*;\n' +
        'public class Main {\n' +
        '    public static void main(String[] a) throws Exception {\n' +
        '        BufferedReader br = new BufferedReader(new InputStreamReader(System.in));\n' +
        '        StringBuilder sb = new StringBuilder();\n' +
        '        String l;\n' +
        '        while ((l = br.readLine()) != null) sb.append(l).append("\\n");\n' +
        '        String s = sb.toString();\n' +
        '        int START = ' + start + ', CHUNK = ' + chunk + ';\n' +
        '        if (START < s.length()) System.out.print(s.substring(START, Math.min(s.length(), START + CHUNK)));\n' +
        '    }\n' +
        '}\n';
    }
  };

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
      var badge = el('span', 'cfdk-badge', 'possibly cut off');
      badge.title = info.reasons.join('; ');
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
    if (info.cut) {
      wrap.appendChild(el('div', 'cfdk-note',
        'Codeforces is showing only part of this test: ' + info.reasons.join('; ') +
        '. The download is named .PARTIAL so it cannot be mistaken for the full file.'));
    }
    var pre = el('pre', 'cfdk-pre');
    pre.textContent = text;
    wrap.appendChild(pre);
    return wrap;
  }

  function snippetSection(langKey) {
    var box = el('div', 'cfdk-section');
    box.appendChild(el('h4', 'cfdk-h4', 'Echo the input yourself'));

    var controls = el('div', 'cfdk-controls');
    var sel = el('select', 'cfdk-select');
    [['cpp', 'C++17'], ['python', 'Python 3'], ['java', 'Java']].forEach(function (pair) {
      var o = el('option', null, pair[1]);
      o.value = pair[0];
      if (pair[0] === (langKey || 'cpp')) o.selected = true;
      sel.appendChild(o);
    });
    controls.appendChild(sel);

    var start = el('input', 'cfdk-input');
    start.type = 'number';
    start.min = '0';
    start.step = '400';
    start.value = '0';
    controls.appendChild(start);

    var startLbl = el('span', 'cfdk-hint', 'start at character');
    controls.appendChild(startLbl);
    box.appendChild(controls);

    var code = el('pre', 'cfdk-pre cfdk-code');
    box.appendChild(code);

    var copyBtn = el('button', 'cfdk-btn', 'Copy snippet');
    box.appendChild(copyBtn);

    function refresh() {
      code.textContent = ECHO[sel.value](parseInt(start.value, 10) || 0, 400);
    }
    sel.addEventListener('change', refresh);
    start.addEventListener('input', refresh);
    copyBtn.addEventListener('click', function () { copyText(code.textContent, copyBtn); });
    refresh();

    var warn = el('ul', 'cfdk-warn');
    ['You submit it yourself. This extension never submits anything.',
     'Multi-test inputs: Codeforces shows the output of the first test this program fails, which may not be the test you wanted.',
     'Codeforces cuts shown output at about 400 characters, so move "start at character" to 400, 800, ... to page through a long input.'
    ].forEach(function (t) { warn.appendChild(el('li', null, t)); });
    box.appendChild(warn);
    return box;
  }

  function render(panelBody, data, lang) {
    panelBody.textContent = '';

    var meta = el('div', 'cfdk-meta');
    meta.appendChild(el('span', 'cfdk-chip', 'test ' + data.test));
    if (data.verdict) meta.appendChild(el('span', 'cfdk-chip cfdk-chip-bad', data.verdict));
    if (data.time) meta.appendChild(el('span', 'cfdk-hint', data.time + ' ms'));
    if (data.memory) meta.appendChild(el('span', 'cfdk-hint', data.memory + ' KB'));
    panelBody.appendChild(meta);

    if (data.checker) {
      var cc = el('div', 'cfdk-checker');
      cc.appendChild(el('strong', null, 'Checker comment: '));
      cc.appendChild(document.createTextNode(data.checker.trim()));
      panelBody.appendChild(cc);
    }

    var diff = el('div', 'cfdk-section');
    diff.appendChild(el('h4', 'cfdk-h4', 'Your output vs the jury answer'));
    if (data.output == null || data.answer == null) {
      diff.appendChild(el('div', 'cfdk-hint',
        'Codeforces shows no ' + (data.output == null ? 'participant output' : 'jury answer') +
        ' for this verdict, so there is nothing to compare.'));
      panelBody.appendChild(diff);
    } else {
    var mine = tokenize(data.output);
    var jury = tokenize(data.answer);
    var idx = firstDiff(mine, jury);
    if (idx === -1) {
      diff.appendChild(el('div', 'cfdk-hint',
        'The tokens match. This verdict is not a token mismatch (it may be a checker rule, a runtime error or a limit).'));
    } else {
      diff.appendChild(el('div', 'cfdk-hint',
        'First difference at token ' + (idx + 1) + '. Your output has ' + mine.length +
        ' tokens, the answer has ' + jury.length + '. Codeforces compares token by token, ignoring whitespace.'));
      diff.appendChild(diffRow('jury', jury, idx, 'cfdk-mark-good'));
      diff.appendChild(diffRow('yours', mine, idx, 'cfdk-mark-bad'));
    }
    panelBody.appendChild(diff);
    }

    panelBody.appendChild(minimizerRow(data, lang));
    /* Test hook: lets the fixture and the repo's checks build the same export. */
    window.__cfdkBuildCase = function () { return buildCase(data, lang); };

    var base = 'cf-' + problemCode() + '-test' + data.test;
    if (data.input != null) panelBody.appendChild(fileBlock('Input', data.input, base + '-input', '.in'));
    if (data.answer != null) panelBody.appendChild(fileBlock('Jury answer', data.answer, base + '-answer', '.out'));
    if (data.output != null) panelBody.appendChild(fileBlock('Your output', data.output, base + '-yours', '.out'));
    if (data.input == null && data.answer == null) {
      panelBody.appendChild(el('div', 'cfdk-note', 'This verdict carries no test data (for example a compilation error).'));
    }

    panelBody.appendChild(snippetSection(lang.key));
    panelBody.appendChild(el('div', 'cfdk-hint cfdk-footer',
      'CF Debug Kit reads this page only. It stores nothing, sends nothing, and never submits code.'));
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
    var verdict = readVerdict();
    if (!verdict.rejected) return;
    var panel = mount(verdict, readLanguage());
    if (document.documentElement.getAttribute('data-cfdk-autoload') === '1') {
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
