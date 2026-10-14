/**
 * Hover text for side labels (SPEC §2, decision F26): on screen a long label is shortened in the middle, and wherever
 * it is shown its full form is available on hover. A provider holds the labels of the files on screen; components
 * give `useLabelTitle()(text)` as the `title` of any text that may hold a label.
 */
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { fullTextOf, screenLabels, sideLabels, type SideNames } from './state/labels';

type LabelTitle = (text: string) => string | undefined;

const LabelTitleContext = createContext<LabelTitle>(() => undefined);

/** The hover text for the labels of `names`; none while they are unknown. */
function labelTitleOf(names: SideNames | null): LabelTitle {
  if (!names) return () => undefined;
  const short = screenLabels(names);
  const full = sideLabels(names);
  return (text) => fullTextOf(text, short, full);
}

/** Provides the hover text for the labels of `names`, the files and sheets on screen. */
export function LabelTitleProvider({ names, children }: { names: SideNames | null; children: ReactNode }) {
  const title = useMemo(() => labelTitleOf(names), [names]);
  return <LabelTitleContext.Provider value={title}>{children}</LabelTitleContext.Provider>;
}

/** The hover text of a displayed text: the text with its shortened labels in full, or undefined. */
export function useLabelTitle(): LabelTitle {
  return useContext(LabelTitleContext);
}
