const INTERVIEW_META_REGEX = /<interview_meta>\s*[\s\S]*?\s*<\/interview_meta>/gi;
const INTERVIEW_META_UNCLOSED_REGEX = /<interview_meta>[\s\S]*$/i;

export function stripInterviewMetaFromLegacy(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(INTERVIEW_META_REGEX, '')
    .replace(INTERVIEW_META_UNCLOSED_REGEX, '')
    .trim();
}
