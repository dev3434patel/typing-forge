interface Header { key: string; value: string }
export function apacheRules(
  config: { headers: { source: string; headers: Header[] }[]; rewrites: { source: string; destination: string }[] },
  options?: { noindex?: boolean },
): string;
