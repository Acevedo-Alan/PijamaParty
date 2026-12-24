import { createContext, useContext } from 'react';

/**
 * T-E8-36 (UC-50): whether the store's components are drawn inside the back office's preview. There they look the same
 * but do nothing outside the page: no cart, no analytics, no sharing and no reading ahead.
 */
export const PreviewMode = createContext(false);

export function useIsPreview(): boolean {
  return useContext(PreviewMode);
}
