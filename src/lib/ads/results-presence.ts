/**
 * Whether a post-test results unit is on the page. The footer unit steps aside
 * while it is, so two inline ads never sit directly on top of each other.
 */
let mounted = 0;
const listeners = new Set<() => void>();

export function resultsUnitMounted(): () => void {
  mounted += 1;
  listeners.forEach((listener) => listener());
  return () => {
    mounted -= 1;
    listeners.forEach((listener) => listener());
  };
}

export const resultsPresence = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
  shown: () => mounted > 0,
};
