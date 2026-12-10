export const STRICT_CSP: string;
export const ADSENSE_SCRIPT_HOSTS: readonly string[];
export const HEADER_CSP: string;
export const STRICT_META_CSP: string;
export const GOOGLE_ADS_TXT_CERTIFICATION: string;
export const DEFAULT_ADSENSE_CLIENT: string;
export function adsenseClient(environment?: Record<string, string | undefined>): string;
export function adsTxt(client: string): string;
