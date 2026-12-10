import { useEffect, useState } from "react";
import { ADS_CONFIG } from "@/lib/ads/config";
import { showPrivacyChoices, watchConsentRegion } from "@/lib/ads/adsense-loader";

/**
 * Lets visitors in the EEA, UK and Switzerland reopen Google's consent message
 * to change or withdraw their ad choices. Hidden where no consent message applies.
 */
export function PrivacyChoicesLink({ className = "" }: { className?: string }) {
  const [applies, setApplies] = useState(false);
  useEffect(() => (ADS_CONFIG.enabled ? watchConsentRegion(setApplies) : undefined), []);
  if (!ADS_CONFIG.enabled || !applies) return null;
  return (
    <button type="button" className={className} onClick={showPrivacyChoices}>
      Privacy and cookie choices
    </button>
  );
}
