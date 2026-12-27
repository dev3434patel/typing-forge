/** The answers are counted by the server of the Sparow account, so a build without accounts asks nothing. */
export const felt = import.meta.env.VITE_ACCOUNT === 'on'

let early = false
if (felt && typeof addEventListener !== 'undefined') addEventListener('sparow:work-done', (e) => { early ||= !!(e as CustomEvent).detail })
/** Whether work was finished before the question's own file was here, such as a card that the page opens with. */
export const missed = () => early
