import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TypingInput, TypingPassage, TypingProgress, TypingResults, useTypingSession } from '../react';

function Example({ labelled = false }: { labelled?: boolean }) {
  const session = useTypingSession({ text: 'cat કિ' });
  return <><TypingPassage session={session} lang="gu" /><TypingInput session={session} id={labelled ? 'field' : undefined} /><TypingProgress session={session} /><TypingResults session={session} /></>;
}
// Typing itself is checked in a real browser by scripts/test-toolkit.mjs.
describe('React toolkit markup', () => {
  const html = renderToStaticMarkup(<Example />);
  it('renders on the server and gives screen readers the plain passage', () => {
    expect(html).toContain('>cat કિ</span><span aria-hidden="true">');
    expect(html).toContain('<span data-status="untyped">કિ</span>');
    expect(html).toContain('data-current="true">c</span>');
  });
  it('names its controls, unless the page provides a label', () => {
    expect(html).toContain('aria-label="Type the passage"');
    expect(html).toContain('aria-label="Passage completed"');
    expect(renderToStaticMarkup(<Example labelled />)).not.toContain('Type the passage');
  });
  it('shows no results before the end', () => {
    expect(html).toContain('<div role="status"></div>');
  });
});
