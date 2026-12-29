import { Component } from 'react';

export class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="mx-auto max-w-xl p-6">
        <h1 className="text-2xl font-semibold tracking-tight">This page stopped working</h1>
        <p className="mt-2">Reload to try again. Changes marked “Saved” are safe.</p>
        <div className="mt-4 flex gap-3">
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
            Reload page
          </button>
          <a className="btn" href="/">
            All plans
          </a>
        </div>
      </main>
    );
  }
}
