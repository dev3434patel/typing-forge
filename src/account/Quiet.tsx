import { Component, type ReactNode } from 'react'

/** Parts of the account come from the network. If one does not arrive, the page goes on without it and says so where somebody waits for it. */
export class Quiet extends Component<{ said: string; bar?: boolean; children: ReactNode }, { bad: boolean }> {
  state = { bad: false }
  static getDerivedStateFromError() { return { bad: true } }
  render() {
    const { said, bar, children } = this.props
    return !this.state.bad ? children : !said ? null : bar ? <div className="spa"><p className="spa-bar" role="alert">{said}</p></div> : <p className="spd-wait" role="alert">{said}</p>
  }
}
