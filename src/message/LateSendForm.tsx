import { useEffect, useState, type ComponentProps, type ComponentType } from 'react'
import { heads, MAIL } from './head'
import type { SendForm } from './SendForm'

type Props = ComponentProps<typeof SendForm>

/** The form comes in a file of its own, so that the other pages load no slower. The address below it works without the form. */
export function LateSendForm(props: Props) {
  const [Form, setForm] = useState<ComponentType<Props> | null>(null)
  const [bad, setBad] = useState(false)
  useEffect(() => {
    let gone = false
    import('./SendForm').then((m) => { if (!gone) setForm(() => m.SendForm) }, () => { if (!gone) setBad(true) })
    return () => { gone = true }
  }, [])
  return (
    <>
      {Form ? <Form key={props.kind} {...props} /> : !bad && <div style={{ minHeight: props.kind === 'ideas' ? 760 : 460 }} />}
      <p>{heads[props.lang ?? 'en'].mail} <a href={`mailto:${MAIL}`} style={{ textDecoration: 'underline', textUnderlineOffset: 3 }}>{MAIL}</a></p>
    </>
  )
}
