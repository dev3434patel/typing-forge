import { useNavigate } from "react-router-dom";
import {
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
} from "@/components/ui/command";
import { DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useBack } from "@/common/useBack";
import { usePreferences } from "@/contexts/PreferencesContext";
import { THEMES } from "@/lib/themes";
import { isBackendConfigured } from "@/services/php-api";
export function CommandPalette({
  open,
  onOpenChange,
  onCloseAutoFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus?: (event: Event) => void;
}) {
  const navigate = useNavigate();
  useBack(open, () => onOpenChange(false));
  const { updatePreferences } = usePreferences();
  const go = (href: string) => {
    onOpenChange(false);
    navigate(href);
  };
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} onCloseAutoFocus={onCloseAutoFocus}>
      <DialogTitle className="sr-only">SparowTyping commands</DialogTitle>
      <DialogDescription className="sr-only">
        Search pages and themes. Use the arrow keys and Enter to choose.
      </DialogDescription>
      <CommandInput placeholder="Where would you like to go?" />
      <CommandList>
        <CommandEmpty>Nothing found.</CommandEmpty>
        <CommandGroup heading="Go to">
          {[
            ["Practice", "/"],
            ["Adaptive learning", "/learn"],
            ["Typing course and lessons", "/lessons"],
            ["Race", "/race"],
            ["Typing games", "/games"],
            ["Sky Strike · typing shooter", "/games/sky-strike"],
            ["Daily run · same waves for everyone", "/games/sky-strike?mode=daily"],
            ["1 minute typing test", "/1-minute-typing-test"],
            ["Hindi typing test · हिंदी टाइपिंग टेस्ट", "/hindi-typing-test"],
            ["Hindi typing lessons · हिंदी के पाठ", "/hindi-typing"],
            ["Hindi keyboard charts to print · कीबोर्ड चार्ट", "/hindi-keyboard-chart"],
            ["Hindi typing certificate · प्रमाणपत्र", "/hindi-typing-certificate"],
            ["Kruti Dev typing test", "/krutidev-typing-test"],
            ["InScript Hindi typing test", "/inscript-hindi-typing-test"],
            ["Gujarati typing test", "/gujarati-typing-test"],
            ["Typing tests in Indian languages", "/indian-language-typing-test"],
            ["Daily quests and progression", "/progression"],
            ["Practice studio · themes, fonts and language", "/studio"],
            ["Typing class · set work and print results", "/classroom"],
            ...(isBackendConfigured
              ? [
                  ["Friends · private typing duels", "/friends"],
                  ["Arena · up to eight human racers", "/arena"],
                  ["Rankings", "/leaderboard"],
                ]
              : []),
            ["Progress and history", "/stats"],
            ["Settings and preferences", "/settings"],
            ["About & metrics", "/about"],
            ["Keyboard Lab", "/keyboard-lab"],
            ["Privacy", "/privacy"],
            ["Delete my results", "/profile#delete"],
          ].map(([label, href]) => (
            <CommandItem key={href} onSelect={() => go(href)}>
              {label}
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandGroup heading="Theme">
          {THEMES.map((theme) => (
            <CommandItem
              key={theme.id}
              onSelect={() => {
                updatePreferences({ theme: theme.id });
                onOpenChange(false);
              }}
            >
              {theme.name}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
