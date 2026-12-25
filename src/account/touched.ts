/** Whether the visitor has done anything on this page yet. An untouched page may open again by itself to show newer work. */
let yes = false
if (typeof addEventListener !== 'undefined') for (const e of ['input', 'pointerdown', 'keydown']) addEventListener(e, () => { yes = true }, { capture: true, passive: true })
export const touched = () => yes
