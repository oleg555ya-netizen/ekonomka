import { Component, type ReactNode } from "react";
import { getLanguage, translate } from "@/lib/ekonomka/i18n";

type Props = { children: ReactNode };
type State = { error: Error | null };

/** Keeps one broken screen from blanking the whole preview. */
export class SectionBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    const lang = getLanguage();
    return (
      <div className="px-4 pt-8">
        <p className="text-sm font-bold tracking-wide text-primary uppercase">Ekonomka</p>
        <h1 className="font-display text-3xl">{translate(lang, "error.title")}</h1>
        <p className="mt-2 text-sm break-words text-muted">{this.state.error.message || translate(lang, "error.fallback")}</p>
        <button type="button" className="mt-4 h-11 rounded-full bg-primary px-4 font-bold text-paper" onClick={() => this.setState({ error: null })}>
          {translate(lang, "common.continue")}
        </button>
      </div>
    );
  }
}
