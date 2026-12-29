import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import PropTypes from 'prop-types';
import Prism from 'prismjs';
import 'prismjs/components/prism-clike';
import 'prismjs/components/prism-javascript';
import 'prismjs/components/prism-typescript';
import 'prismjs/components/prism-python';
import 'prismjs/components/prism-java';
import 'prismjs/components/prism-c';
import 'prismjs/components/prism-cpp';
import 'prismjs/components/prism-sql';
import {
  Play,
  RotateCcw,
  Copy,
  Check,
  Code2,
  Terminal,
  ChevronDown,
  ChevronUp,
  Sparkles,
  X,
  Info,
} from 'lucide-react';
import { toast } from '@/store/uiStore';
import { cn } from '@/lib/utils/cn';
import { isUntouchedStarter, normalizeLanguage } from '@/lib/utils/interviewMeta';
import { getCodeCompletions } from '@/lib/interview/codeCompletions';
import { runJavaScriptInSandbox } from '@/lib/interview/jsSandbox';
import styles from './InterviewCodeEditor.module.scss';

const MOBILE_CODE_SYMBOLS = ['{', '}', '(', ')', ';', '=>', '[', ']', '"'];

export const STARTER_TEMPLATES = {
  javascript: `/**
 * Solution implementation
 * @param {any} input
 * @return {any}
 */
function solution(input) {
  // Write your code here

}
`,
  typescript: `/**
 * Type-safe solution implementation
 */
function solution(input: unknown): unknown {
  // Write your code here

}
`,
  python: `class Solution:
    def solve(self, input_data):
        # Write your code here
        pass
`,
  java: `class Solution {
    public Object solve(Object input) {
        // Write your code here
        return null;
    }
}
`,
  cpp: `#include <iostream>
#include <vector>

class Solution {
public:
    void solve() {
        // Write your code here
    }
};
`,
  sql: `-- Write your SQL query statement below
SELECT
    id,
    created_at
FROM records
WHERE status = 'active';
`,
};

export const SUPPORTED_LANGUAGES = [
  { id: 'javascript', label: 'JavaScript (Node.js)' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'python', label: 'Python 3' },
  { id: 'java', label: 'Java 17' },
  { id: 'cpp', label: 'C++ 20' },
  { id: 'sql', label: 'SQL (PostgreSQL)' },
];

const PRISM_GRAMMAR_MAP = {
  javascript: () => Prism.languages.javascript,
  typescript: () => Prism.languages.typescript || Prism.languages.javascript,
  python: () => Prism.languages.python,
  java: () => Prism.languages.java || Prism.languages.clike,
  cpp: () => Prism.languages.cpp || Prism.languages.c || Prism.languages.clike,
  sql: () => Prism.languages.sql,
};

function computeCaretPopupCoords(text, caretIndex, scrollTop = 0, scrollLeft = 0) {
  const before = text.slice(0, caretIndex);
  const rows = before.split('\n');
  const lineIndex = rows.length - 1;
  const colIndex = rows[rows.length - 1].length;
  const lineHeight = 22;
  const charWidth = 7.8;
  const top = Math.max(8, (lineIndex + 1) * lineHeight + 14 - scrollTop);
  const left = Math.max(12, Math.min(340, colIndex * charWidth + 14 - scrollLeft));
  return { top, left };
}

export function InterviewCodeEditor({
  code,
  onChange,
  language = 'javascript',
  onLanguageChange,
  starterCode = null,
  suggestedLanguage = null,
  entry = '',
  visibleTests = [],
  isExecuting = false,
  onRunCode,
  onRunResult,
  placeholder = '// Write your code solution here...',
  embedded = false,
}) {
  const [copied, setCopied] = useState(false);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [consoleOutput, setConsoleOutput] = useState(null);
  const [isRunningSim, setIsRunningSim] = useState(false);
  const [pendingTemplateLang, setPendingTemplateLang] = useState(null);

  // Local non-cheating autocomplete popup state
  const [suggestions, setSuggestions] = useState([]);
  const [suggestionIndex, setSuggestionIndex] = useState(0);
  const [suggestionMeta, setSuggestionMeta] = useState(null); // { replaceStart, replaceEnd, top, left }

  const textareaRef = useRef(null);
  const lineNumbersRef = useRef(null);
  const preOverlayRef = useRef(null);

  const normalizedSuggested = normalizeLanguage(suggestedLanguage);
  const isJsExecutable = language === 'javascript';

  const getTemplateForLanguage = useCallback(
    (lang) => {
      const normalizedLang = normalizeLanguage(lang) || 'javascript';
      if (
        starterCode &&
        starterCode.trim() &&
        (!normalizedSuggested || normalizedLang === normalizedSuggested)
      ) {
        return starterCode;
      }
      return STARTER_TEMPLATES[normalizedLang] || STARTER_TEMPLATES.javascript;
    },
    [starterCode, normalizedSuggested],
  );

  const activeTemplate = useMemo(
    () => getTemplateForLanguage(language),
    [getTemplateForLanguage, language],
  );

  const hasCustomTemplate = Boolean(
    starterCode &&
      starterCode.trim() &&
      (!normalizedSuggested || language === normalizedSuggested),
  );

  useEffect(() => {
    setPendingTemplateLang(null);
  }, [starterCode, normalizedSuggested]);

  useEffect(() => {
    setSuggestions([]);
    setSuggestionMeta(null);
  }, [starterCode, normalizedSuggested, language]);

  const lines = useMemo(() => {
    const text = code || '';
    return text.split('\n').map((_, i) => i + 1);
  }, [code]);

  // Prism highlighted HTML for overlay
  const highlightedHtml = useMemo(() => {
    const source = code || '';
    if (!source) return '';
    const getter = PRISM_GRAMMAR_MAP[language];
    const grammar = getter ? getter() : Prism.languages.javascript;
    try {
      const safe = grammar ? Prism.highlight(source, grammar, language) : source;
      return source.endsWith('\n') ? `${safe}\n` : safe;
    } catch {
      return source;
    }
  }, [code, language]);

  const handleScroll = (e) => {
    const { scrollTop, scrollLeft } = e.target;
    if (lineNumbersRef.current) {
      lineNumbersRef.current.scrollTop = scrollTop;
    }
    if (preOverlayRef.current) {
      preOverlayRef.current.scrollTop = scrollTop;
      preOverlayRef.current.scrollLeft = scrollLeft;
    }
    if (suggestions.length > 0) {
      setSuggestions([]);
      setSuggestionMeta(null);
    }
  };

  const closeSuggestions = useCallback(() => {
    setSuggestions([]);
    setSuggestionIndex(0);
    setSuggestionMeta(null);
  }, []);

  const refreshSuggestions = useCallback(
    (nextCode, caretIndex, { force = false } = {}) => {
      const minChars = force ? 1 : 2;
      const result = getCodeCompletions({
        code: nextCode,
        language,
        caretIndex,
        minChars,
        limit: 8,
      });

      if (!result.items.length) {
        closeSuggestions();
        return;
      }

      const ta = textareaRef.current;
      const coords = computeCaretPopupCoords(
        nextCode,
        caretIndex,
        ta?.scrollTop || 0,
        ta?.scrollLeft || 0,
      );

      setSuggestions(result.items);
      setSuggestionIndex(0);
      setSuggestionMeta({
        replaceStart: result.replaceStart,
        replaceEnd: result.replaceEnd,
        top: coords.top,
        left: coords.left,
      });
    },
    [language, closeSuggestions],
  );

  const applySuggestion = useCallback(
    (item) => {
      const textarea = textareaRef.current;
      if (!item || !suggestionMeta) return;
      const currentValue = code || '';
      const updated =
        currentValue.slice(0, suggestionMeta.replaceStart) +
        item.insertText +
        currentValue.slice(suggestionMeta.replaceEnd);
      const nextCaret = suggestionMeta.replaceStart + item.insertText.length;

      onChange(updated);
      closeSuggestions();

      setTimeout(() => {
        if (textarea) {
          textarea.focus();
          textarea.selectionStart = textarea.selectionEnd = nextCaret;
        }
      }, 0);
    },
    [code, suggestionMeta, onChange, closeSuggestions],
  );

  const handleCodeChange = (e) => {
    const nextValue = e.target.value;
    const caret = e.target.selectionStart ?? nextValue.length;
    onChange(nextValue);
    refreshSuggestions(nextValue, caret);
  };

  const handleInsertSymbol = (symbol) => {
    const textarea = textareaRef.current;
    const currentValue = code || '';
    const start = textarea?.selectionStart ?? currentValue.length;
    const end = textarea?.selectionEnd ?? start;
    const updated = currentValue.slice(0, start) + symbol + currentValue.slice(end);
    const nextCaret = start + symbol.length;

    onChange(updated);
    closeSuggestions();

    requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.selectionStart = textareaRef.current.selectionEnd = nextCaret;
      }
    });
  };

  const handleKeyDown = (e) => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    // Manual autocomplete trigger: Ctrl+Space
    if (e.ctrlKey && e.code === 'Space') {
      e.preventDefault();
      refreshSuggestions(code || '', textarea.selectionStart ?? 0, { force: true });
      return;
    }

    // Keyboard navigation inside active autocomplete dropdown
    if (suggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSuggestionIndex((prev) => (prev + 1) % suggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSuggestionIndex((prev) => (prev - 1 + suggestions.length) % suggestions.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        applySuggestion(suggestions[suggestionIndex]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        closeSuggestions();
        return;
      }
    }

    const { selectionStart, selectionEnd, value } = textarea;

    // Tab: insert 2 spaces
    if (e.key === 'Tab') {
      e.preventDefault();
      const tabSpaces = '  ';
      const newValue =
        value.substring(0, selectionStart) + tabSpaces + value.substring(selectionEnd);
      onChange(newValue);
      setTimeout(() => {
        textarea.selectionStart = textarea.selectionEnd = selectionStart + tabSpaces.length;
      }, 0);
      return;
    }

    // Enter: preserve indentation
    if (e.key === 'Enter') {
      e.preventDefault();
      const currentLine = value.substring(0, selectionStart).split('\n').pop() || '';
      const match = currentLine.match(/^\s*/);
      let indent = match ? match[0] : '';

      const trimmed = currentLine.trimEnd();
      if (trimmed.endsWith('{') || trimmed.endsWith(':') || trimmed.endsWith('(')) {
        indent += '  ';
      }

      const insertion = '\n' + indent;
      const newValue =
        value.substring(0, selectionStart) + insertion + value.substring(selectionEnd);
      onChange(newValue);
      setTimeout(() => {
        textarea.selectionStart = textarea.selectionEnd = selectionStart + insertion.length;
      }, 0);
      return;
    }

    // Auto-close pairs
    const pairMap = {
      '(': ')',
      '[': ']',
      '{': '}',
      '"': '"',
      "'": "'",
      '`': '`',
    };

    if (pairMap[e.key] && selectionStart === selectionEnd) {
      e.preventDefault();
      const closeChar = pairMap[e.key];
      const newValue =
        value.substring(0, selectionStart) + e.key + closeChar + value.substring(selectionEnd);
      onChange(newValue);
      setTimeout(() => {
        textarea.selectionStart = textarea.selectionEnd = selectionStart + 1;
      }, 0);
    }
  };

  const handleReset = () => {
    onChange(activeTemplate);
    setPendingTemplateLang(null);
    setConsoleOutput(null);
    closeSuggestions();
    toast.info(
      hasCustomTemplate
        ? 'Reset to this question’s starter template'
        : `Reset to default ${language} template`,
    );
  };

  const handleLanguageSelect = (nextLang) => {
    if (nextLang === language) return;

    const currentKnownTemplates = [
      activeTemplate,
      starterCode,
      STARTER_TEMPLATES[language],
      ...Object.values(STARTER_TEMPLATES),
    ];
    const hasEdits = !isUntouchedStarter(code, currentKnownTemplates);

    onLanguageChange?.(nextLang);
    closeSuggestions();

    if (hasEdits) {
      setPendingTemplateLang(nextLang);
    } else {
      setPendingTemplateLang(null);
      onChange(getTemplateForLanguage(nextLang));
    }
  };

  const handleLoadPendingTemplate = () => {
    if (!pendingTemplateLang) return;
    onChange(getTemplateForLanguage(pendingTemplateLang));
    setPendingTemplateLang(null);
    closeSuggestions();
  };

  const pendingLangLabel = pendingTemplateLang
    ? SUPPORTED_LANGUAGES.find((l) => l.id === pendingTemplateLang)?.label || pendingTemplateLang
    : '';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast.success('Code copied to clipboard');
    } catch {
      toast.error('Failed to copy code');
    }
  };

  // Real sandboxed JS execution (zero fake metrics); honest "Not executed" notice for non-JS
  const handleRun = async () => {
    if (onRunCode) {
      onRunCode(code, language);
      return;
    }

    setConsoleOpen(true);

    if (!isJsExecutable) {
      const honestResult = {
        status: 'not_executed',
        message: `${language.toUpperCase()} execution is not enabled in the browser sandbox yet.`,
        detail: 'Your code will be reviewed on submission for correctness, edge cases, and complexity.',
        cases: [],
      };
      setConsoleOutput(honestResult);
      onRunResult?.({ ran: false, language, selfRun: false });
      toast.info('Not executed in browser — code will be reviewed on submit');
      return;
    }

    setIsRunningSim(true);
    const result = await runJavaScriptInSandbox({
      code,
      entry,
      tests: visibleTests,
    });
    setIsRunningSim(false);
    onRunResult?.(result);

    if (result.error) {
      setConsoleOutput({
        status: 'error',
        durationMs: result.durationMs,
        logs: result.logs,
        error: result.error,
        cases: result.cases.map((c) => ({
          status: c.passed ? 'Passed' : 'Failed',
          name: c.name,
          output: c.error ? c.error : c.passed ? `Got ${c.actual}` : `Expected ${c.expected}, got ${c.actual}`,
        })),
        selfRun: true,
      });
      toast.error(result.timedOut ? 'Execution timed out' : `Runtime error: ${result.error}`);
      return;
    }

    if (result.total > 0) {
      const allPassed = result.passed === result.total;
      setConsoleOutput({
        status: allPassed ? 'success' : 'error',
        durationMs: result.durationMs,
        passed: result.passed,
        total: result.total,
        logs: result.logs,
        cases: result.cases.map((c) => ({
          status: c.passed ? 'Passed' : 'Failed',
          name: c.name,
          output: c.error ? c.error : c.passed ? `Got ${c.actual}` : `Expected ${c.expected}, got ${c.actual}`,
        })),
        selfRun: true,
      });
      if (allPassed) {
        toast.success(`All ${result.total} visible tests passed (self-run)`);
      } else {
        toast.info(`${result.passed}/${result.total} visible tests passed`);
      }
    } else {
      setConsoleOutput({
        status: 'syntax_ok',
        durationMs: result.durationMs,
        logs: result.logs,
        message:
          result.mode === 'syntax_only'
            ? 'Syntax valid (sandbox worker unavailable in this environment).'
            : 'Code ran cleanly in sandbox. No automated tests are attached to this question.',
        cases: [],
        selfRun: true,
      });
      toast.success('JavaScript ran cleanly (no attached unit tests)');
    }
  };

  return (
    <div className={cn(styles.editorContainer, embedded && styles.embedded)}>
      {/* Top Editor Toolbar */}
      <div className={styles.editorToolbar}>
        <div className={styles.toolbarLeft}>
          <div className={styles.langSelectorWrap}>
            <Code2 size={14} className={styles.langIcon} />
            <select
              className={styles.langSelect}
              value={language}
              onChange={(e) => handleLanguageSelect(e.target.value)}
              aria-label="Select programming language"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.id} value={lang.id}>
                  {lang.label}
                </option>
              ))}
            </select>
          </div>
          {!isJsExecutable && (
            <span className={styles.notExecBadge} title="Browser sandbox currently executes JavaScript only">
              <Info size={11} />
              Not executed
            </span>
          )}
        </div>

        <div className={styles.toolbarRight}>
          <button
            type="button"
            className={styles.toolBtn}
            onClick={handleCopy}
            title="Copy code"
            aria-label="Copy code"
          >
            {copied ? <Check size={13} className={styles.successIcon} /> : <Copy size={13} />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>

          <button
            type="button"
            className={styles.toolBtn}
            onClick={handleReset}
            title={
              hasCustomTemplate
                ? 'Reset to question starter template'
                : 'Reset code template'
            }
            aria-label={
              hasCustomTemplate
                ? 'Reset to question starter template'
                : 'Reset code template'
            }
          >
            <RotateCcw size={13} />
            <span>Reset</span>
          </button>

          <button
            type="button"
            className={cn(styles.toolBtn, styles.runBtn)}
            onClick={handleRun}
            disabled={isExecuting || isRunningSim}
            title={
              isJsExecutable
                ? visibleTests.length > 0
                  ? 'Run visible tests in browser sandbox'
                  : 'Run syntax & runtime check in browser sandbox'
                : 'Check review status'
            }
            aria-label={isJsExecutable ? 'Run tests' : 'Check review status'}
          >
            <Play size={13} fill="currentColor" />
            <span>
              {isRunningSim
                ? 'Running...'
                : isJsExecutable
                  ? visibleTests.length > 0
                    ? 'Run Tests'
                    : 'Run Code'
                  : 'Review Info'}
            </span>
          </button>
        </div>
      </div>

      {/* Non-destructive language switch notice when candidate has edited code */}
      {pendingTemplateLang && (
        <div className={styles.langNoticeBar} role="status">
          <span className={styles.langNoticeText}>
            Switched to <strong>{pendingLangLabel}</strong>. Your edited code was kept.
          </span>
          <div className={styles.langNoticeActions}>
            <button
              type="button"
              className={styles.langNoticeBtn}
              onClick={handleLoadPendingTemplate}
            >
              Load {pendingLangLabel} template
            </button>
            <button
              type="button"
              className={styles.langNoticeDismiss}
              onClick={() => setPendingTemplateLang(null)}
              aria-label="Keep current code"
            >
              <X size={13} />
            </button>
          </div>
        </div>
      )}

      {/* Compact mobile/touch symbol row to reduce keyboard switching */}
      <div className={styles.mobileSymbolBar} role="toolbar" aria-label="Code symbols">
        {MOBILE_CODE_SYMBOLS.map((sym) => (
          <button
            key={sym}
            type="button"
            className={styles.mobileSymbolBtn}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handleInsertSymbol(sym)}
            aria-label={`Insert ${sym}`}
          >
            {sym}
          </button>
        ))}
      </div>

      {/* Editor Canvas: Gutter + Prism Highlight Overlay + Transparent Textarea */}
      <div className={styles.editorCanvas}>
        <div className={styles.gutter} ref={lineNumbersRef} aria-hidden="true">
          {lines.map((num) => (
            <div key={num} className={styles.lineNumber}>
              {num}
            </div>
          ))}
        </div>

        <div className={styles.codeSurface}>
          <pre
            ref={preOverlayRef}
            className={styles.syntaxOverlay}
            aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: highlightedHtml }}
          />

          <textarea
            ref={textareaRef}
            className={styles.codeTextarea}
            value={code}
            onChange={handleCodeChange}
            onKeyDown={handleKeyDown}
            onScroll={handleScroll}
            onBlur={() => setTimeout(closeSuggestions, 120)}
            placeholder={placeholder}
            spellCheck="false"
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            aria-label="Code editor"
          />

          {suggestions.length > 0 && suggestionMeta && (
            <div
              className={styles.autocompleteMenu}
              style={{ top: `${suggestionMeta.top}px`, left: `${suggestionMeta.left}px` }}
              role="listbox"
              aria-label="Code suggestions"
            >
              {suggestions.map((item, idx) => (
                <button
                  key={`${item.kind}-${item.label}`}
                  type="button"
                  role="option"
                  aria-selected={idx === suggestionIndex}
                  className={cn(
                    styles.autocompleteItem,
                    idx === suggestionIndex && styles.autocompleteItemActive,
                  )}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    applySuggestion(item);
                  }}
                >
                  <span className={styles.autocompleteLabel}>{item.label}</span>
                  <span className={styles.autocompleteKind}>{item.kind}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Collapsible Execution / Test Drawer */}
      {consoleOpen && (
        <div className={styles.consoleDrawer}>
          <div className={styles.consoleHeader} onClick={() => setConsoleOpen(!consoleOpen)}>
            <div className={styles.consoleTitle}>
              <Terminal size={13} />
              <span>Console & Test Results</span>
              {consoleOutput?.status === 'success' && (
                <span className={styles.statusSuccessPill}>
                  {consoleOutput.passed}/{consoleOutput.total} Passed (self-run)
                </span>
              )}
              {consoleOutput?.status === 'syntax_ok' && (
                <span className={styles.statusInfoPill}>Ran (self-run)</span>
              )}
              {consoleOutput?.status === 'not_executed' && (
                <span className={styles.statusWarnPill}>Not Executed</span>
              )}
              {consoleOutput?.status === 'error' && (
                <span className={styles.statusErrorPill}>
                  {consoleOutput.total > 0
                    ? `${consoleOutput.passed ?? 0}/${consoleOutput.total} Passed`
                    : 'Run Failed'}
                </span>
              )}
            </div>
            <button
              type="button"
              className={styles.toggleConsoleBtn}
              aria-label="Toggle console"
            >
              {consoleOpen ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
            </button>
          </div>

          <div className={styles.consoleBody}>
            {isRunningSim ? (
              <div className={styles.consoleRunning}>
                <Sparkles size={14} className={styles.spinIcon} />
                <span>Executing in isolated browser sandbox (3s timeout)...</span>
              </div>
            ) : consoleOutput ? (
              <div className={styles.consoleResults}>
                {typeof consoleOutput.durationMs === 'number' && (
                  <div className={styles.metricsRow}>
                    <span>
                      Duration: <strong>{consoleOutput.durationMs}ms</strong>
                    </span>
                    {consoleOutput.selfRun && (
                      <span className={styles.selfRunNote}>Browser sandbox (self-run)</span>
                    )}
                  </div>
                )}
                {consoleOutput.message && (
                  <div className={styles.infoBox}>
                    <span>{consoleOutput.message}</span>
                    {consoleOutput.detail && <p>{consoleOutput.detail}</p>}
                  </div>
                )}
                {consoleOutput.error && (
                  <div className={styles.errorBox}>
                    <code>{consoleOutput.error}</code>
                  </div>
                )}
                {consoleOutput.logs?.length > 0 && (
                  <div className={styles.logsBox}>
                    {consoleOutput.logs.map((line, i) => (
                      <div key={i} className={styles.logLine}>
                        {line}
                      </div>
                    ))}
                  </div>
                )}
                {consoleOutput.cases?.length > 0 && (
                  <div className={styles.testCasesList}>
                    {consoleOutput.cases.map((c, i) => (
                      <div
                        key={i}
                        className={cn(
                          styles.testCaseItem,
                          c.status === 'Passed' && styles.casePassed,
                          c.status === 'Failed' && styles.caseFailed,
                        )}
                      >
                        <span className={styles.caseBadge}>{c.status}</span>
                        <span className={styles.caseName}>{c.name}</span>
                        <span className={styles.caseOutput}>{c.output}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <p className={styles.emptyConsoleNotice}>
                {isJsExecutable
                  ? 'Click "Run Tests" to execute JavaScript in the browser sandbox.'
                  : 'Non-JavaScript languages are reviewed on submission.'}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

InterviewCodeEditor.propTypes = {
  code: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
  language: PropTypes.string,
  onLanguageChange: PropTypes.func,
  starterCode: PropTypes.string,
  suggestedLanguage: PropTypes.string,
  entry: PropTypes.string,
  visibleTests: PropTypes.arrayOf(PropTypes.object),
  isExecuting: PropTypes.bool,
  onRunCode: PropTypes.func,
  onRunResult: PropTypes.func,
  placeholder: PropTypes.string,
  embedded: PropTypes.bool,
};
