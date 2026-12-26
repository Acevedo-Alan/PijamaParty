/** The path of the results page of a text (UC-26). */
export function searchPath(text: string): string {
  return `/buscar?${new URLSearchParams({ q: text }).toString()}`;
}
