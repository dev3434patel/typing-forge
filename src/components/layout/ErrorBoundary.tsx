import { Component, type ErrorInfo, type ReactNode } from "react";
import "./app-recovery.css";
export class ErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  /** Most views load when they are opened. Without a connection that fails, and works again once it is back. */
  back = () => location.reload();
  componentWillUnmount() {
    window.removeEventListener("online", this.back);
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(_error: Error, _info: ErrorInfo) {
    /* Keep user text out of diagnostic logs. */
    if (navigator.onLine === false) window.addEventListener("online", this.back, { once: true });
  }
  render() {
    if (this.state.failed && navigator.onLine === false)
      return (
        <main className="app-recovery" id="main-content">
          <p className="app-recovery-label">You are offline</p>
          <h1>This page needs the internet.</h1>
          <p>
            It opens by itself when the internet is back. Your results are safe on this device.
          </p>
          <button type="button" onClick={() => {
            window.addEventListener("popstate", () => {
              // The page before it works, so nothing may reload it under a running test.
              window.removeEventListener("online", this.back);
              this.setState({ failed: false });
            }, { once: true });
            history.back();
          }}>
            Go back
          </button>
        </main>
      );
    if (this.state.failed)
      return (
        <main className="app-recovery" id="main-content">
          <p className="app-recovery-label">This page stopped working</p>
          <h1>Please load it again.</h1>
          <p>
            Your saved results are safe on this device.
          </p>
          <button type="button" onClick={() => location.reload()}>
            Reload SparowTyping
          </button>
        </main>
      );
    return this.props.children;
  }
}
