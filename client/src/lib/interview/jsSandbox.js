const SANDBOX_TIMEOUT_MS = 3000;

/**
 * Builds the isolated opaque-origin iframe srcdoc that spawns a Web Worker
 * to run candidate JavaScript code against real test cases with no DOM/cookie/network access.
 */
function buildSandboxSrcDoc() {
  return `<!doctype html>
<html>
<head>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:;">
</head>
<body>
<script>
window.addEventListener('message', function(ev) {
  var payload = ev.data || {};
  var code = String(payload.code || '');
  var entry = payload.entry ? String(payload.entry) : '';
  var tests = Array.isArray(payload.tests) ? payload.tests : [];
  var timeoutMs = Number(payload.timeoutMs) || 3000;

  var workerSrc = [
    'self.onmessage = function(e) {',
    '  var d = e.data || {};',
    '  var code = d.code || "";',
    '  var entry = d.entry || "";',
    '  var tests = Array.isArray(d.tests) ? d.tests : [];',
    '  var logs = [];',
    '  var safeConsole = {',
    '    log: function() { logs.push(Array.prototype.slice.call(arguments).map(formatVal).join(" ")); },',
    '    warn: function() { logs.push("[warn] " + Array.prototype.slice.call(arguments).map(formatVal).join(" ")); },',
    '    error: function() { logs.push("[error] " + Array.prototype.slice.call(arguments).map(formatVal).join(" ")); }',
    '  };',
    '  function formatVal(v) {',
    '    if (typeof v === "string") return v;',
    '    try { return JSON.stringify(v); } catch (_) { return String(v); }',
    '  }',
    '  function deepEqual(a, b) {',
    '    if (Object.is(a, b)) return true;',
    '    if (typeof a !== typeof b || a === null || b === null) return false;',
    '    if (Array.isArray(a) !== Array.isArray(b)) return false;',
    '    if (Array.isArray(a)) {',
    '      if (a.length !== b.length) return false;',
    '      for (var i = 0; i < a.length; i++) { if (!deepEqual(a[i], b[i])) return false; }',
    '      return true;',
    '    }',
    '    if (typeof a === "object") {',
    '      var ka = Object.keys(a), kb = Object.keys(b);',
    '      if (ka.length !== kb.length) return false;',
    '      for (var j = 0; j < ka.length; j++) {',
    '        var k = ka[j];',
    '        if (!Object.prototype.hasOwnProperty.call(b, k) || !deepEqual(a[k], b[k])) return false;',
    '      }',
    '      return true;',
    '    }',
    '    return false;',
    '  }',
    '  var start = performance.now();',
    '  try {',
    '    var wrapped = "var console = arguments[0];\\n" + code + "\\n" + (entry ? "return (typeof " + entry + " === \\"function\\" ? " + entry + " : null);" : "return null;");',
    '    var fnFactory = new Function(wrapped);',
    '    var targetFn = fnFactory(safeConsole);',
    '    if (tests.length === 0) {',
    '      var durationOnly = Math.max(0, Math.round(performance.now() - start));',
    '      self.postMessage({ ran: true, mode: "syntax_and_run", durationMs: durationOnly, logs: logs, cases: [], passed: 0, total: 0 });',
    '      return;',
    '    }',
    '    if (typeof targetFn !== "function") {',
    '      self.postMessage({ ran: true, error: "Expected function \\"" + entry + "\\" to be defined.", durationMs: Math.max(0, Math.round(performance.now() - start)), logs: logs, cases: [], passed: 0, total: tests.length });',
    '      return;',
    '    }',
    '    var cases = [];',
    '    var passed = 0;',
    '    for (var t = 0; t < tests.length; t++) {',
    '      var tc = tests[t] || {};',
    '      var name = tc.name || ("Test " + (t + 1));',
    '      var args = Array.isArray(tc.args) ? tc.args : [];',
    '      var expected = tc.expected;',
    '      try {',
    '        var clonedArgs = JSON.parse(JSON.stringify(args));',
    '        var actual = targetFn.apply(null, clonedArgs);',
    '        var ok = deepEqual(actual, expected);',
    '        if (ok) passed++;',
    '        cases.push({ name: name, passed: ok, expected: formatVal(expected), actual: formatVal(actual), error: null, hidden: Boolean(tc.hidden) });',
    '      } catch (caseErr) {',
    '        cases.push({ name: name, passed: false, expected: formatVal(expected), actual: null, error: String(caseErr && caseErr.message || caseErr), hidden: Boolean(tc.hidden) });',
    '      }',
    '    }',
    '    self.postMessage({ ran: true, mode: "tests", durationMs: Math.max(0, Math.round(performance.now() - start)), logs: logs, cases: cases, passed: passed, total: tests.length });',
    '  } catch (err) {',
    '    self.postMessage({ ran: true, error: String(err && err.message || err), durationMs: Math.max(0, Math.round(performance.now() - start)), logs: logs, cases: [], passed: 0, total: tests.length });',
    '  }',
    '};'
  ].join('\\n');

  var blob = new Blob([workerSrc], { type: 'application/javascript' });
  var workerUrl = URL.createObjectURL(blob);
  var worker = new Worker(workerUrl);
  var done = false;

  var timer = setTimeout(function() {
    if (done) return;
    done = true;
    worker.terminate();
    URL.revokeObjectURL(workerUrl);
    parent.postMessage({
      requestId: payload.requestId,
      result: {
        ran: true,
        timedOut: true,
        error: 'Execution timed out after ' + timeoutMs + 'ms (possible infinite loop).',
        durationMs: timeoutMs,
        logs: [],
        cases: [],
        passed: 0,
        total: tests.length
      }
    }, '*');
  }, timeoutMs);

  worker.onmessage = function(we) {
    if (done) return;
    done = true;
    clearTimeout(timer);
    worker.terminate();
    URL.revokeObjectURL(workerUrl);
    parent.postMessage({ requestId: payload.requestId, result: we.data }, '*');
  };

  worker.onerror = function(err) {
    if (done) return;
    done = true;
    clearTimeout(timer);
    worker.terminate();
    URL.revokeObjectURL(workerUrl);
    parent.postMessage({
      requestId: payload.requestId,
      result: {
        ran: true,
        error: String(err && err.message || 'Worker runtime error'),
        durationMs: 0,
        logs: [],
        cases: [],
        passed: 0,
        total: tests.length
      }
    }, '*');
  };

  worker.postMessage({ code: code, entry: entry, tests: tests });
});
</script>
</body>
</html>`;
}

/**
 * Runs JavaScript code in a sandboxed opaque-origin iframe + Web Worker with a hard timeout.
 * Returns honest pass/fail counts and real wall-clock durationMs (no fabricated memory metrics).
 *
 * @param {{ code: string, entry?: string, tests?: Array<{ name?: string, args?: any[], expected?: any, hidden?: boolean }>, timeoutMs?: number }} params
 * @returns {Promise<{ ran: boolean, timedOut?: boolean, error?: string | null, durationMs: number, logs: string[], cases: Array<any>, passed: number, total: number, visiblePassed: number, visibleTotal: number, hiddenPassed: number, hiddenTotal: number, selfRun: boolean }>}
 */
export function runJavaScriptInSandbox({
  code = '',
  entry = '',
  tests = [],
  timeoutMs = SANDBOX_TIMEOUT_MS,
}) {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return Promise.resolve({
      ran: false,
      error: 'Browser sandbox is unavailable in this environment.',
      durationMs: 0,
      logs: [],
      cases: [],
      passed: 0,
      total: tests.length,
      visiblePassed: 0,
      visibleTotal: tests.filter((t) => !t?.hidden).length,
      hiddenPassed: 0,
      hiddenTotal: tests.filter((t) => t?.hidden).length,
      selfRun: true,
    });
  }

  // Fallback gracefully in jsdom/test environments lacking real Worker/srcdoc messaging
  if (typeof Worker === 'undefined' || typeof URL?.createObjectURL !== 'function') {
    const start = performance.now();
    try {
      new Function(code);
      return Promise.resolve({
        ran: true,
        mode: 'syntax_only',
        error: null,
        durationMs: Math.max(0, Math.round(performance.now() - start)),
        logs: [],
        cases: [],
        passed: 0,
        total: tests.length,
        visiblePassed: 0,
        visibleTotal: tests.filter((t) => !t?.hidden).length,
        hiddenPassed: 0,
        hiddenTotal: tests.filter((t) => t?.hidden).length,
        selfRun: true,
      });
    } catch (err) {
      return Promise.resolve({
        ran: true,
        mode: 'syntax_only',
        error: err.message || 'Syntax error',
        durationMs: Math.max(0, Math.round(performance.now() - start)),
        logs: [],
        cases: [],
        passed: 0,
        total: tests.length,
        visiblePassed: 0,
        visibleTotal: tests.filter((t) => !t?.hidden).length,
        hiddenPassed: 0,
        hiddenTotal: tests.filter((t) => t?.hidden).length,
        selfRun: true,
      });
    }
  }

  return new Promise((resolve) => {
    const requestId = `sb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const iframe = document.createElement('iframe');
    iframe.setAttribute('sandbox', 'allow-scripts');
    iframe.setAttribute('referrerpolicy', 'no-referrer');
    iframe.style.display = 'none';
    iframe.srcdoc = buildSandboxSrcDoc();

    let settled = false;
    const cleanup = () => {
      window.removeEventListener('message', handleMessage);
      clearTimeout(hardTimer);
      iframe.remove();
    };

    const finish = (rawResult) => {
      if (settled) return;
      settled = true;
      cleanup();
      const cases = Array.isArray(rawResult?.cases) ? rawResult.cases : [];
      const visibleCases = cases.filter((c) => !c.hidden);
      const hiddenCases = cases.filter((c) => c.hidden);
      resolve({
        ran: Boolean(rawResult?.ran),
        timedOut: Boolean(rawResult?.timedOut),
        mode: rawResult?.mode || (tests.length ? 'tests' : 'syntax_and_run'),
        error: rawResult?.error || null,
        durationMs: Number(rawResult?.durationMs) || 0,
        logs: Array.isArray(rawResult?.logs) ? rawResult.logs : [],
        cases: visibleCases,
        passed: Number(rawResult?.passed) || 0,
        total: Number(rawResult?.total ?? tests.length),
        visiblePassed: visibleCases.filter((c) => c.passed).length,
        visibleTotal: tests.filter((t) => !t?.hidden).length,
        hiddenPassed: hiddenCases.filter((c) => c.passed).length,
        hiddenTotal: tests.filter((t) => t?.hidden).length,
        selfRun: true,
      });
    };

    const handleMessage = (event) => {
      if (event.source !== iframe.contentWindow) return;
      if (event.data?.requestId !== requestId) return;
      finish(event.data.result);
    };

    const hardTimer = setTimeout(() => {
      finish({
        ran: true,
        timedOut: true,
        error: `Execution timed out after ${timeoutMs}ms (possible infinite loop).`,
        durationMs: timeoutMs,
        logs: [],
        cases: [],
        passed: 0,
        total: tests.length,
      });
    }, timeoutMs + 500);

    window.addEventListener('message', handleMessage);
    iframe.onload = () => {
      iframe.contentWindow?.postMessage({ requestId, code, entry, tests, timeoutMs }, '*');
    };
    document.body.appendChild(iframe);
  });
}
