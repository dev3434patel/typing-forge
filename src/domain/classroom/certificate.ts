import { aggregateAccuracy, type ClassAggregate } from './model';
export function certificateFacts(member: ClassAggregate, includeAlias = false) {
  return { title: 'Practice summary', alias: includeAlias ? member.alias : null, sessions: member.sessions, minutes: member.activeMs / 60000, inputAccuracy: aggregateAccuracy(member), bestWpm: member.bestWpm, statement: member.verification === 'replay-checked-not-human-verified' ? 'The numbers were checked by SparowTyping, not who typed. Not a verified speed certificate.' : 'The numbers come from the class list of the teacher. Not a verified speed certificate.' };
}
export function certificateHtml(member: ClassAggregate, includeAlias = false): string {
  const facts = certificateFacts(member, includeAlias);
  const escape = (text: string) => text.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>SparowTyping practice summary</title><style>body{font-family:system-ui,sans-serif;padding:48px;color:#12151c}main{border:2px solid #283895;padding:48px;max-width:900px;margin:auto}h1{font-size:36px}dl{display:grid;grid-template-columns:1fr 1fr;gap:24px}dt{font-size:14px}dd{margin:8px 0;font-size:28px}p{line-height:1.6}@media print{body{padding:0}button{display:none}}</style><main><p>SparowTyping</p><h1>${escape(facts.title)}</h1>${facts.alias ? `<h2>${escape(facts.alias)}</h2>` : ''}<dl><div><dt>Tests</dt><dd>${facts.sessions}</dd></div><div><dt>Time typed</dt><dd>${facts.minutes.toFixed(1)} minutes</dd></div><div><dt>Accuracy</dt><dd>${facts.inputAccuracy === null ? 'Not measured' : `${facts.inputAccuracy.toFixed(1)}%`}</dd></div><div><dt>Best WPM</dt><dd>${facts.bestWpm.toFixed(1)}</dd></div></dl><p>${escape(facts.statement)}</p><p>This page holds no email address, no class code and nothing that was typed.</p></main></html>`;
}
export async function downloadCertificate(member: ClassAggregate, includeAlias = false) {
  await document.fonts.ready;
  const facts = certificateFacts(member, includeAlias);
  const canvas = document.createElement('canvas'); canvas.width = 1200; canvas.height = 800;
  const context = canvas.getContext('2d'); if (!context) throw new Error('This browser cannot make the picture. Use Print / Save PDF.');
  context.fillStyle = '#F4F6FA'; context.fillRect(0, 0, 1200, 800); context.strokeStyle = '#283895'; context.lineWidth = 4; context.strokeRect(35, 35, 1130, 730);
  context.fillStyle = '#141824'; context.font = '700 32px "Chakra Petch",sans-serif'; context.fillText('SparowTyping', 80, 110); context.font = '600 38px Inter,sans-serif'; context.fillText(facts.title, 80, 200);
  context.font = '24px Inter,sans-serif'; if (facts.alias) context.fillText(facts.alias, 80, 255);
  context.fillText(`${facts.sessions} ${facts.sessions === 1 ? 'test' : 'tests'} · ${facts.minutes.toFixed(1)} minutes typed`, 80, 350);
  context.fillText(`Accuracy: ${facts.inputAccuracy === null ? 'not measured' : `${facts.inputAccuracy.toFixed(1)}%`} · Best WPM: ${facts.bestWpm.toFixed(1)}`, 80, 410);
  context.font = '20px Inter,sans-serif';
  context.fillText(facts.statement, 80, 560);
  context.fillText('This page holds no email address, no class code and nothing that was typed.', 80, 610);
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve)); if (!blob) throw new Error('Image export failed.');
  const url = URL.createObjectURL(blob), anchor = document.createElement('a'); anchor.href = url; anchor.download = 'sparowtyping-practice-summary.png'; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function printCertificate(member: ClassAggregate, includeAlias = false) {
  const popup = window.open('', '_blank'); if (!popup) throw new Error('Allow this print window, or download the PNG.');
  popup.opener = null; popup.document.open(); popup.document.write(certificateHtml(member, includeAlias)); popup.document.close(); popup.focus(); popup.print();
}
