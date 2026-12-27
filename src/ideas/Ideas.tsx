import { useEffect, useRef, useState } from 'react';
import { heading, ideas, type Idea } from './list';
import './ideas.css';

const t = { large: 'See it large', close: 'Close', save: 'Save the picture', open: 'Open' };

/** Three finished pictures about this tool. Each opens large and leads to the page it is about. */
export function Ideas({ className = '' }: { className?: string }) {
  const [shown, setShown] = useState<Idea | null>(null);
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (shown && box.current && !box.current.open) box.current.showModal();
  }, [shown]);
  return (
    <section className={`ideas ${className}`} aria-labelledby="ideas-title">
      <h2 id="ideas-title">{heading}</h2>
      <ul>
        {ideas.map((idea) => (
          <li key={idea.id}>
            <a
              className="ideas-picture"
              href={`/ideas/${idea.id}.webp`}
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || typeof HTMLDialogElement === 'undefined') return;
                event.preventDefault();
                setShown(idea);
              }}
            >
              <img src={`/ideas/${idea.id}-s.webp`} width={540} height={675} alt={idea.alt} loading="lazy" decoding="async" />
              <span className="ideas-large">{t.large}</span>
            </a>
            <h3><a href={idea.href}>{idea.title}</a></h3>
            <p>{idea.line}</p>
          </li>
        ))}
      </ul>
      {shown && (
        <dialog ref={box} className="ideas-box" aria-label={shown.title} onClose={() => setShown(null)} onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
          <img src={`/ideas/${shown.id}.webp`} width={1080} height={1350} alt={shown.alt} />
          <p>
            <button type="button" onClick={() => box.current?.close()}>{t.close}</button>
            <a href={`/ideas/${shown.id}.webp`} download={`${shown.id}.webp`}>{t.save}</a>
            <a href={shown.href} onClick={() => box.current?.close()}>{t.open}</a>
          </p>
        </dialog>
      )}
    </section>
  );
}
