# NexAI mobile UX implementation plan

Prepared for Shivam Garade, 29 December 2026

## Key decisions

- **Add `interactive-widget=resizes-content`.** It now works on iOS too, from [Safari 27.3](https://webkit.org/blog/18661/webkit-features-for-safari-27-3/) (14 December 2026). Older iOS still needs a small `visualViewport` fallback.
- **Use native `<dialog>` + `showModal()` for every sheet and the drawer.** The top layer escapes your `transform` / `backdrop-filter` trap, and you get focus handling, focus restore, Esc and Android Back.
- **One `ChatComposer`**, two rows, one primary button that changes between voice, send and stop.
- **One change to your list:** on touch, Enter should insert a newline, so use `enterKeyHint="enter"`, not `"send"`.

The snippets are untested against your code. Class, store and token names are placeholders; `--size-touch` and `--composer-height` are new variables.

## 1. Viewport and keyboard

```html
<meta name="viewport"
  content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
```

| Browser | Who resizes for the keyboard |
| --- | --- |
| Android Chrome, iOS 27.3+ | The browser, via the meta tag |
| iOS 27.2 and older | `useVisualViewport` below |

`globals.scss`: remove `position: fixed; inset: 0` from `html` and `body`.

```scss
:root {
  --size-touch: 44px;
  --composer-height: 96px;
}

html,
body {
  height: 100%;
  margin: 0;
  overflow: hidden;
  overscroll-behavior: none;
  background: var(--color-bg);
}

#root {
  position: fixed;
  top: var(--app-top, 0px);
  left: 0;
  right: 0;
  height: var(--app-height, 100dvh);
  display: flex;
  flex-direction: column;
}

button { touch-action: manipulation; }

// iOS zooms the page when a focused field is under 16px.
// Check that no module class overrides this with a smaller size.
@media (pointer: coarse) {
  input, textarea, select { font-size: max(16px, 1em); }
}
```

Call this once in `App`. It does nothing when the browser has already resized the layout, so there is no double offset.

```js
import { useEffect } from 'react';

export function useVisualViewport() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    let frame = 0;

    const apply = () => {
      frame = 0;
      if (vv.scale > 1.01) return; // pinch zoom, not a keyboard
      const hidden = root.clientHeight - vv.height;
      if (hidden > 120) {          // ignores small toolbar changes
        root.style.setProperty('--app-height', `${vv.height}px`);
        root.style.setProperty('--app-top', `${vv.offsetTop}px`);
      } else {
        root.style.removeProperty('--app-height');
        root.style.removeProperty('--app-top');
      }
    };
    const schedule = () => { frame ||= requestAnimationFrame(apply); };

    vv.addEventListener('resize', schedule);
    vv.addEventListener('scroll', schedule);
    return () => {
      cancelAnimationFrame(frame);
      vv.removeEventListener('resize', schedule);
      vv.removeEventListener('scroll', schedule);
    };
  }, []);
}
```

Safe areas:

```scss
// Topbar.module.scss
.topbar {
  padding-top: env(safe-area-inset-top, 0px);
  padding-left: max(var(--space-2), env(safe-area-inset-left, 0px));
  padding-right: max(var(--space-2), env(safe-area-inset-right, 0px));
}

// ChatComposer.module.scss
.dock {
  padding: var(--space-2)
    max(var(--space-2), env(safe-area-inset-right, 0px))
    max(var(--space-2), env(safe-area-inset-bottom, 0px))
    max(var(--space-2), env(safe-area-inset-left, 0px));
}
@media (pointer: coarse) {
  .dock:has(textarea:focus) { padding-bottom: var(--space-2); }
}
```

Voice dictation: delete the `focus()` calls in `onInterim` and `onResult`.

```js
const applyTranscript = (text) => {
  setValue(text); // no focus(), so the keyboard stays closed
  requestAnimationFrame(() => {
    const el = textareaRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  });
};
```

## 2. Unified ChatComposer

Move state (text, files, skills, model, voice, submit) into `useComposer()` and the view into `<ChatComposer variant="hero" | "dock">`. Start from the `ChatHero` two-row layout. `variant` changes only the wrapper and placeholder.

```
IDLE
┌──────────────────────────────────┐
│ Message NexAI…                   │
│ [+] [Model ▾]        [Mic] [≋]   │
└──────────────────────────────────┘
TYPING
│ Explain closures|                │
│ [+] [Model ▾]        [Mic] [↑]   │
MULTI-LINE WITH FILES
│ [file.pdf ×] [img ×]   (scrolls) │
│ line 1                           │
│ line 2  (grows, then scrolls)    │
│ [+] [Model ▾]        [Mic] [↑]   │
DICTATING
│ live transcript…                 │
│ [×]  Listening 0:07        [✓]   │
HANDS-FREE (replaces composer)
│ ≋≋≋ Speaking…       [Mute] [End] │
IMAGE MODE
│ Describe an image…               │
│ [+] [Image ×]        [Mic] [↑]   │
STREAMING (draft still editable)
│ next question|                   │
│ [+] [Model ▾]        [Mic] [■]   │
```

**320px math:** 320 − 16 dock padding − 2 border − 16 box padding = 286px. `+`, mic and primary take 132px, three 8px gaps take 24px, leaving 130px for the model chip. The textarea gets 286px instead of about 120px.

Slash skills and attachments live in the `+` sheet; typing `/` still opens skills.

```jsx
const mode = isStreaming ? 'stop' : hasContent ? 'send' : 'voice';
const { Icon, label, run } = {
  stop:  { Icon: Square,     label: 'Stop response',    run: stop },
  send:  { Icon: ArrowUp,    label: 'Send message',     run: submit },
  voice: { Icon: AudioLines, label: 'Start voice mode', run: startVoiceMode }, // blur the textarea inside
}[mode];

const isTouch = window.matchMedia('(pointer: coarse)').matches;

const onKeyDown = (e) => {
  if (e.key !== 'Enter' || e.nativeEvent.isComposing) return; // Hindi/Marathi IME safe
  if (e.metaKey || e.ctrlKey || (!isTouch && !e.shiftKey)) {
    e.preventDefault();
    if (!isStreaming) submit();
  }
};

// JSX
<textarea rows={1} enterKeyHint={isTouch ? 'enter' : 'send'} onKeyDown={onKeyDown} />
<button type="button" className={s.primary} aria-label={label}
  onMouseDown={(e) => e.preventDefault()} // keeps the keyboard open
  onClick={run}>
  <Icon size={20} />
</button>
```

```scss
.box {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  padding: var(--space-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
}
.textarea {
  width: 100%;
  border: 0;
  resize: none;
  background: transparent;
  color: var(--color-text);
  max-height: min(140px, calc(var(--app-height, 100dvh) * 0.3));
  overflow-y: auto;
}
.toolbar { display: flex; align-items: center; gap: var(--space-2); }
.tool,
.primary {
  flex: none;
  display: grid;
  place-items: center;
  width: var(--size-touch);
  height: var(--size-touch);
  border: 0;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text);
}
.primary {
  padding: var(--space-1); // 44px hit area, 36px visible circle
  background: var(--color-accent) content-box;
  color: var(--color-on-accent);
}
.model {
  min-width: 0;
  height: var(--size-touch);
  margin-right: auto;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.remove { position: relative; width: 24px; height: 24px; }
.remove::after { content: ''; position: absolute; inset: -10px; } // 44px
@media (max-width: 767px) { .disclaimer { display: none; } } // show it on Hero only
```

### Swipeable bottom sheet

Use it for attachments, model selector, slash skills and the drawer.

```jsx
// Sheet.jsx
import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useSwipeClose } from './useSwipeClose';
import s from './Sheet.module.scss';

export default function Sheet({ open, ...props }) {
  return open ? createPortal(<SheetDialog {...props} />, document.body) : null;
}

function SheetDialog({ onClose, title, side = 'bottom', children }) {
  const ref = useRef(null);
  const swipe = useSwipeClose(ref, side, onClose);

  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close(); // returns focus to the trigger
  }, []);

  return (
    <dialog
      ref={ref}
      className={`${s.sheet} ${s[side]}`}
      aria-label={title}
      onClose={(e) => { if (!e.currentTarget.open) onClose(); }} // ignores StrictMode replay
      onClick={(e) => {
        e.stopPropagation(); // portal events still bubble in React
        if (e.target === e.currentTarget) onClose(); // backdrop tap
      }}
      {...(side === 'left' ? swipe : {})}
    >
      <header className={s.header} {...(side === 'bottom' ? swipe : {})}>
        <h2>{title}</h2>
        <button type="button" onClick={onClose} aria-label="Close"><X size={20} /></button>
      </header>
      <div className={s.body}>{children}</div>
    </dialog>
  );
}
```

```js
// useSwipeClose.js
import { useRef } from 'react';

export function useSwipeClose(ref, side, onClose) {
  const g = useRef(null);
  const isLeft = side === 'left';

  const reset = () => {
    g.current = null;
    ref.current?.style.removeProperty('--drag');
    ref.current?.style.removeProperty('transition');
  };

  return {
    onPointerDown(e) {
      // contains() skips events from nested portaled sheets
      if (e.pointerType === 'mouse' || !e.currentTarget.contains(e.target)) return;
      g.current = { x: e.clientX, y: e.clientY, t: e.timeStamp, d: 0, on: false };
    },
    onPointerMove(e) {
      const s = g.current;
      if (!s) return;
      const dx = e.clientX - s.x;
      const dy = e.clientY - s.y;
      const main = isLeft ? -dx : dy; // positive means closing
      const cross = isLeft ? dy : dx;
      if (!s.on) {
        if (Math.abs(cross) > 8 && Math.abs(cross) > Math.abs(main)) { g.current = null; return; }
        if (main < 10) return;
        s.on = true; // capture only now, so taps still work
        e.currentTarget.setPointerCapture(e.pointerId);
        ref.current.style.transition = 'none';
      }
      s.d = Math.max(0, main);
      ref.current.style.setProperty('--drag', `${isLeft ? -s.d : s.d}px`);
    },
    onPointerUp(e) {
      const s = g.current;
      if (s?.on && (s.d > 80 || s.d / (e.timeStamp - s.t) > 0.5)) onClose();
      reset();
    },
    onPointerCancel: reset,
  };
}
```

```scss
// Sheet.module.scss
.sheet {
  border: 0;
  padding: 0;
  max-width: 100%;
  background: var(--color-surface);
  color: var(--color-text);
  transition: translate 0.15s ease-out;
  &[open] { display: flex; flex-direction: column; }
  &::backdrop { background: var(--color-overlay); }
}
.bottom {
  width: 100%;
  max-height: 80dvh;
  margin: auto auto 0;
  padding-bottom: env(safe-area-inset-bottom, 0px);
  border-radius: var(--radius-lg) var(--radius-lg) 0 0;
  translate: 0 var(--drag, 0px);
  .header { touch-action: none; }
}
.left {
  width: min(85vw, 320px);
  height: 100dvh;
  max-height: 100dvh;
  margin: 0 auto 0 0;
  padding: env(safe-area-inset-top, 0px) 0 env(safe-area-inset-bottom, 0px)
    env(safe-area-inset-left, 0px);
  translate: var(--drag, 0px) 0;
  touch-action: pan-y;
}
.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-2) var(--space-3);
  button { width: var(--size-touch); height: var(--size-touch); }
}
.body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  touch-action: pan-y;
}
```

## 3. MessageThread

### Composer height

Put the scroll area, jump button and dock inside one `.threadWrap` (the host).

```js
export function useComposerHeight(dockRef, hostRef) {
  useLayoutEffect(() => {
    const host = hostRef.current;
    const ro = new ResizeObserver(([entry]) => {
      host.style.setProperty('--composer-height', `${entry.borderBoxSize[0].blockSize}px`);
    });
    ro.observe(dockRef.current, { box: 'border-box' });
    return () => ro.disconnect();
  }, [dockRef, hostRef]);
}
```

```scss
.threadWrap { position: relative; flex: 1; min-height: 0; }
.scrollArea {
  height: 100%;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding-bottom: calc(var(--composer-height) + var(--space-3));
}
.dockSlot { position: absolute; left: 0; right: 0; bottom: 0; }
.jump {
  position: absolute;
  right: var(--space-3);
  bottom: calc(var(--composer-height) + var(--space-2));
  width: var(--size-touch);
  height: var(--size-touch);
  z-index: var(--z-fab);
}
```

Remove the floating Stop button on mobile; the composer’s primary button covers it.

### Scroll lock

Moving up releases the lock; returning to the bottom restores it. Remove `scroll-behavior: smooth` from the scroll area.

```js
export function useStickToBottom(scrollRef, contentRef) {
  const stick = useRef(true);
  const [away, setAway] = useState(false);

  useEffect(() => {
    const el = scrollRef.current;
    let last = el.scrollTop;
    let touching = false;
    const follow = () => { if (stick.current && !touching) el.scrollTop = el.scrollHeight; };
    const onScroll = () => {
      const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
      if (el.scrollTop < last && gap > 4) stick.current = false;
      else if (gap < 48) stick.current = true;
      last = el.scrollTop;
      setAway(gap >= 48);
    };
    const down = () => { touching = true; };
    const up = () => { touching = false; follow(); };

    const ro = new ResizeObserver(follow);
    ro.observe(contentRef.current); // new tokens
    ro.observe(el);                 // keyboard or composer resize
    el.addEventListener('scroll', onScroll, { passive: true });
    el.addEventListener('touchstart', down, { passive: true });
    el.addEventListener('touchend', up);
    el.addEventListener('touchcancel', up);
    return () => {
      ro.disconnect();
      el.removeEventListener('scroll', onScroll);
      el.removeEventListener('touchstart', down);
      el.removeEventListener('touchend', up);
      el.removeEventListener('touchcancel', up);
    };
  }, [scrollRef, contentRef]);

  const jump = () => {
    stick.current = true;
    const el = scrollRef.current;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ top: el.scrollHeight, behavior: calm ? 'auto' : 'smooth' });
  };
  return { away, jump };
}
```

For jank, batch SSE tokens into one state update per frame (flush again on done) and wrap finished messages in `React.memo`.

### Layout, actions and rich blocks

Assistant text goes full width, with a 20px avatar above it. Show Copy, Retry, Read aloud and `⋯` (opens a `Sheet` with the rest).

```scss
@media (max-width: 767px) {
  .assistantRow { flex-direction: column; gap: var(--space-1); }
  .avatar { width: 20px; height: 20px; }
}
.actions { display: flex; gap: var(--space-1); }
.action { width: var(--size-touch); height: var(--size-touch); }
.action::after { content: none; } // no overlapping hit boxes

.prose {
  min-width: 0;
  overflow-wrap: anywhere;
  pre, .tableWrap {
    max-width: 100%;
    overflow-x: auto;
    overscroll-behavior-x: contain;
  }
  pre { overflow-wrap: normal; }
  table { width: max-content; min-width: 100%; }
  th, td { min-width: 96px; max-width: 240px; }
}
.promptHeader { display: flex; gap: var(--space-2); min-width: 0; }
.promptTitle {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
@media (max-width: 360px) { .promptButtonText { display: none; } } // keep aria-label
.timeline { padding-left: var(--space-3); }
.citation { display: flex; align-items: center; min-height: var(--size-touch); }
@media (hover: none) { .expandHint { opacity: 1; } }
```

Wrap tables in your markdown renderer (shown for `react-markdown`):

```jsx
components={{
  table: ({ node, ...props }) => <div className={s.tableWrap}><table {...props} /></div>,
}}
```

For Mermaid, make the whole block a button that opens a full-height `Sheet` with `overflow: auto`. Keep pinch zoom enabled.

## 4. Drawer, Topbar and Hero

### Drawer

Replace `Drawer` + `hideHeader` with `Sheet`. You get the `×`, swipe, focus handling and Back.

```jsx
const { pathname } = useLocation();
useEffect(() => setDrawerOpen(false), [pathname]);

<Sheet open={drawerOpen} onClose={() => setDrawerOpen(false)} title="NexAI" side="left">
  <Sidebar variant="drawer" />
</Sheet>
```

On touch, each row gets one `⋯` button that opens a sheet with Pin, Rename, Open workspace and Delete.

```scss
.row { display: flex; align-items: center; min-height: 48px; }
.rowLink { flex: 1; min-width: 0; align-self: stretch; }
.rowMenu { width: var(--size-touch); height: var(--size-touch); }
@media (pointer: coarse) { .pinButton, .renameButton, .openButton { display: none; } }
```

### Tablet default (768 to 1099px)

Read the media query on first load, not only on resize.

```js
const narrow = window.matchMedia('(max-width: 1099px)');

// in the Zustand store
sidebarCollapsed: narrow.matches,

// in AppShell
useEffect(() => {
  const sync = (e) => useUI.setState({ sidebarCollapsed: e.matches });
  narrow.addEventListener('change', sync);
  return () => narrow.removeEventListener('change', sync);
}, []);
```

If you use `persist`, leave `sidebarCollapsed` out with `partialize`, or the stored value wins.

### Topbar

`[☰]  Chat title…  [New chat] [⋯]`

On touch the title is plain text and Rename moves into `⋯`. New chat is a 44px `SquarePen` button on `/chat/:id`.

### Hero

On phones the intro fills the space and the composer sits at the bottom.

```scss
@media (max-width: 767px) {
  .hero { flex: 1; min-height: 0; display: flex; flex-direction: column; margin: 0; }
  .intro { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; }
  .introInner { margin-block: auto; text-align: center; } // safe centering
  .hero:has(textarea:focus) { .logo, .subtitle { display: none; } }
}
@media (max-height: 480px) { .logo, .subtitle, .starters { display: none; } }
@media (max-height: 300px) { .topbarSlot { display: none; } } // landscape + keyboard
.starters { display: flex; gap: var(--space-2); overflow-x: auto; }
.starter {
  flex: none;
  min-height: var(--size-touch);
  padding: 0 var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-full);
  background: var(--color-surface);
  color: var(--color-text);
}
```

```jsx
{!value && (
  <div className={s.starters}>
    {STARTER_PROMPTS.map((p) => (
      <button key={p.label} type="button" className={s.starter}
        onClick={() => setValue(p.prompt)}>{p.label}</button> // fills, never auto-sends
    ))}
  </div>
)}
```

## 5. Five hidden gotchas

**1. iOS dictation in the installed app can stay silent.** WebKit long [did not support it in Home Screen apps](https://bugs.webkit.org/show_bug.cgi?id=225298), and newer versions still have reports of a mic that listens forever. Call `start()` directly from `onClick`, pause TTS first, and add a watchdog:

```js
const giveUp = setTimeout(() => {
  recognition.abort();
  showVoiceFallback(); // "Try again, open in Safari, or type"
}, 10000);
recognition.addEventListener('result', () => clearTimeout(giveUp));
recognition.addEventListener('end', () => clearTimeout(giveUp));
recognition.start();
```

Also unlock audio playback inside the Start tap, or TTS that arrives later may be blocked.

**2. Backgrounding the app can kill the SSE stream.** Save the reply server-side and refetch it on `visibilitychange`. Make Stop an explicit request, so a dropped connection isn’t treated as Stop.

**3. PWA auto-update can reload mid-interview.** In `vite-plugin-pwa` use `registerType: 'prompt'` and apply the update only when no stream or interview is active. Handle `vite:preloadError` for old lazy chunks after a deploy.

**4. The screen can lock during hands-free or an interview.**

```js
useEffect(() => {
  if (!active || !navigator.wakeLock) return;
  let lock;
  let dead = false;
  const acquire = async () => {
    if (document.visibilityState !== 'visible') return;
    try {
      lock = await navigator.wakeLock.request('screen');
      if (dead) lock.release();
    } catch { /* low battery etc. */ }
  };
  acquire();
  document.addEventListener('visibilitychange', acquire);
  return () => {
    dead = true;
    document.removeEventListener('visibilitychange', acquire);
    lock?.release();
  };
}, [active]);
```

**5. The phone keyboard fights your code editor.** Set `autoCapitalize="off"`, `autoCorrect="off"`, `spellCheck={false}`, and add a key row for `{ } ( ) ; =>`.

### The ones you named

- **Android Back:** `<dialog>` handles it. Don’t also push history entries for overlays; the two conflict.
- **iOS status bar:** use `default` style if you keep a light theme (`black-translucent` draws white text), and update `theme-color` on theme toggle.
- **Overscroll:** covered by `none` on the page and `contain` on scroll areas.
- **Reduced motion and GPU:**

```scss
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
@media (max-width: 767px) {
  .glass {
    backdrop-filter: none;
    transform: none;
    background: var(--color-surface);
  }
}
```

## Build order and checks

1. Meta tag, `globals.scss`, viewport hook, remove voice `focus()`.
2. `Sheet`, then move popovers and drawer onto it.
3. `ChatComposer`.
4. `MessageThread`.
5. Drawer rows, Topbar, Hero, tablet default.
6. Gotchas.

Test on real phones: iOS 27.3+ and one older iOS, each in Safari and installed, plus Android Chrome. Check the installed app carefully; I did not confirm how `interactive-widget` behaves there.

- [ ] Keyboard open: composer sits on the keyboard with no gap
- [ ] Rotate with the keyboard open
- [ ] Android Back closes one layer per press
- [ ] Scroll up mid-stream: no snap back
- [ ] 320px: no horizontal page scroll
