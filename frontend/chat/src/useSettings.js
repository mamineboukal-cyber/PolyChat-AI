import { useEffect, useState } from "react";
import STRINGS from "./strings";
import { fetchSettings } from "./api";

// The page's own texts: shown at once, and kept when GET /settings fails or is slow.
export const FALLBACK_TEXTS = {
  botName: STRINGS.botName,
  welcome: STRINGS.greeting,
  handoffNotice: STRINGS.handoffNotice,
  errorText: STRINGS.errorText,
  waitingNotice: STRINGS.waitingNotice,
};

// The texts the admin can edit (bot name, welcome message, error text). The page
// never waits for them: it starts with FALLBACK_TEXTS and swaps in the server's
// texts when (and if) they arrive.
export default function useSettings(strings = STRINGS) {
  const [texts, setTexts] = useState({});

  useEffect(() => {
    let live = true;
    fetchSettings()
      .then((fromServer) => {
        if (live) setTexts((current) => ({ ...current, ...fromServer, loaded: true }));
      })
      .catch(() => {
        // keep the fallback texts
      });
    return () => {
      live = false;
    };
  }, []);

  const defaults = {welcome:"Hi! I'm Zelli, how can I help you today?",handoffNotice:STRINGS.handoffNotice,
    errorText:"Sorry, something went wrong on our side. Please try again in a moment, or start a new chat.",
    waitingNotice:STRINGS.waitingNotice};
  const fallbacks={...FALLBACK_TEXTS,welcome:strings.greeting,handoffNotice:strings.handoffNotice,errorText:strings.errorText,waitingNotice:strings.waitingNotice};
  const merged={...fallbacks,...texts};
  if(strings.locale !== "en") for(const key of Object.keys(defaults)) {
    if(texts[key] === defaults[key]) merged[key]=fallbacks[key];
  }
  return merged;
}
