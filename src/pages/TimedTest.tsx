import { useLayoutEffect } from "react";
import Index from "./Index";
import { useTestStore } from "@/stores/test-store";

/** Landing routes such as /1-minute-typing-test open the test with that duration selected. */
export default function TimedTest({ seconds }: { seconds: 60 | 180 }) {
  const setSettings = useTestStore((state) => state.setSettings);
  useLayoutEffect(() => {
    setSettings({ mode: "time", duration: seconds });
  }, [seconds, setSettings]);
  return <Index />;
}
