import { Component } from 'react';

/** Last line of defence: a render crash shows a friendly page instead of a blank screen. */
export default class ErrorBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) { console.error('UI crashed:', error); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="mx-auto max-w-md px-4 py-24 text-center">
        <h1 className="text-xl font-semibold">Something went wrong</h1>
        <p className="mt-2 text-muted">The page hit an unexpected problem. Your files were not affected.</p>
        <a href="/" className="btn-primary mt-6">Back to the home page</a>
      </div>
    );
  }
}
