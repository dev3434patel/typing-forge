import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { validatePracticePack } from '@sparowtype/core';
import { TypingInput, TypingPassage, TypingProgress, TypingResults, useTypingSession } from '@sparowtype/core/react';
import english from '../../practice-packs/english-classroom.json';
import gujarati from '../../practice-packs/gujarati-basics.json';
import hindi from '../../practice-packs/hindi-basics.json';
import './style.css';

const packs = [english, hindi, gujarati].map(validatePracticePack);
const passages = packs.flatMap(pack => pack.passages.map(passage => ({ ...passage, key: `${pack.language}/${passage.id}`, language: pack.language, pack: pack.title })));

function App() {
  const [key, setKey] = useState(passages[0].key);
  const passage = passages.find(item => item.key === key) ?? passages[0];
  const session = useTypingSession({ text: passage.text, language: passage.language });
  const { wpm, inputAccuracy } = session.snapshot.metrics;
  return (
    <main>
      <h1>Typing practice</h1>
      <label htmlFor="passage">Passage</label>
      <select id="passage" value={key} onChange={event => setKey(event.target.value)}>
        {packs.map(pack => (
          <optgroup key={pack.title} label={pack.title}>
            {passages.filter(item => item.pack === pack.title).map(item => <option key={item.key} value={item.key}>{item.title}</option>)}
          </optgroup>
        ))}
      </select>
      <TypingPassage session={session} lang={passage.language} className="passage" />
      <TypingProgress session={session} />
      <label htmlFor="typing">Type the passage here</label>
      <TypingInput session={session} id="typing" lang={passage.language} />
      <p className="live">{wpm === null ? 'Start typing to begin.' : `${Math.round(wpm)} WPM, ${Math.floor(inputAccuracy ?? 0)}% accurate`}</p>
      <TypingResults session={session} />
      <button type="button" onClick={session.finish} disabled={session.snapshot.status === 'finished'}>Finish</button>{' '}
      <button type="button" onClick={session.restart}>Start again</button>
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
