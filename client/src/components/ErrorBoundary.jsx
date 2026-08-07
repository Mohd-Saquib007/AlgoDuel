import { Component } from "react";

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error("Unhandled render error:", error, info);
  }

  handleReload = () => {
    this.setState({ hasError: false });
    window.location.href = "/";
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#1E1E1E] px-6 text-center text-white">
        <p className="text-xs font-black uppercase tracking-widest text-red-400">Something went wrong</p>
        <h1 className="text-2xl font-bold">This page hit an unexpected error.</h1>
        <p className="max-w-md text-sm text-gray-400">
          Try reloading — if it keeps happening, let us know what you were doing when it broke.
        </p>
        <button
          onClick={this.handleReload}
          className="mt-2 rounded-xl bg-[#A3FF12] px-6 py-3 text-sm font-bold text-black transition hover:brightness-110"
        >
          Back to home
        </button>
      </div>
    );
  }
}

export default ErrorBoundary;
