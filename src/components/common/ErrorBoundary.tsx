import { Component, type ReactNode } from 'react';

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="state error" role="alert" style={{ margin: 20 }}>
        <p><b>This screen hit an error.</b></p><p>{this.state.error.message}</p>
        <p style={{ marginTop: 8 }}><button type="button" className="btn" onClick={() => this.setState({ error: null })}>Try again</button></p>
      </div>
    );
  }
}
