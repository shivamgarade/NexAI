import { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { InterviewCodeEditor, STARTER_TEMPLATES } from './InterviewCodeEditor';

function ControlledEditor({
  initialCode,
  initialLanguage = 'javascript',
  starterCode = null,
  suggestedLanguage = null,
}) {
  const [code, setCode] = useState(initialCode);
  const [language, setLanguage] = useState(initialLanguage);

  return (
    <InterviewCodeEditor
      code={code}
      onChange={setCode}
      language={language}
      onLanguageChange={setLanguage}
      starterCode={starterCode}
      suggestedLanguage={suggestedLanguage}
    />
  );
}

describe('InterviewCodeEditor Component', () => {
  const customStarter = `/**\n * Implement debounce(fn, delayMs).\n * Constraint: preserve this binding & latest args.\n */\nfunction debounce(fn, delayMs) {\n  // Your implementation\n}`;

  it('renders customizable starter comments and resets back to the question starter template', () => {
    render(
      <ControlledEditor
        initialCode={customStarter}
        initialLanguage="javascript"
        starterCode={customStarter}
        suggestedLanguage="javascript"
      />,
    );

    const textarea = screen.getByRole('textbox', { name: /code editor/i });
    expect(textarea).toHaveValue(customStarter);

    fireEvent.change(textarea, { target: { value: 'function debounce() { return 123; }' } });
    expect(textarea).toHaveValue('function debounce() { return 123; }');

    const resetBtn = screen.getByRole('button', { name: /reset to question starter template/i });
    fireEvent.click(resetBtn);
    expect(textarea).toHaveValue(customStarter);
  });

  it('switches template automatically on language change when code is untouched', () => {
    render(
      <ControlledEditor
        initialCode={customStarter}
        initialLanguage="javascript"
        starterCode={customStarter}
        suggestedLanguage="javascript"
      />,
    );

    const langSelect = screen.getByLabelText(/select programming language/i);
    fireEvent.change(langSelect, { target: { value: 'python' } });

    const textarea = screen.getByRole('textbox', { name: /code editor/i });
    expect(textarea).toHaveValue(STARTER_TEMPLATES.python);
  });

  it('preserves edited code on language switch and lets user load template explicitly', () => {
    const edited = 'function debounce(fn, ms) { let t; return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); }; }';
    render(
      <ControlledEditor
        initialCode={edited}
        initialLanguage="javascript"
        starterCode={customStarter}
        suggestedLanguage="javascript"
      />,
    );

    const langSelect = screen.getByLabelText(/select programming language/i);
    fireEvent.change(langSelect, { target: { value: 'python' } });

    const textarea = screen.getByRole('textbox', { name: /code editor/i });
    expect(textarea).toHaveValue(edited);
    expect(screen.getByRole('status')).toHaveTextContent(/Your edited code was kept/i);

    fireEvent.click(screen.getByRole('button', { name: /Load Python 3 template/i }));
    expect(textarea).toHaveValue(STARTER_TEMPLATES.python);
  });
});
