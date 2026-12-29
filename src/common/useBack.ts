import { useEffect, useRef } from 'react'

/** For a sheet or panel of plain elements: while it is open, Back on a phone closes it. A `<dialog>` with showModal needs nothing. */
export function useBack(open: boolean, close: () => void) {
  const last = useRef(close)
  useEffect(() => { last.current = close })
  useEffect(() => {
    if (!open) return
    let done: (() => void) | undefined, gone = false
    void import('./back').then((m) => { if (!gone) done = m.hold(() => last.current()) }, () => { /* then Back leaves the page, as before */ })
    return () => { gone = true; done?.() }
  }, [open])
}
