import { useEffect, useRef, useState } from "react";
import {LocaleContext, localized, LanguageSelect} from "./locale";
import useChat from "./useChat";
import useSettings from "./useSettings";
import { isEmbedded, notifyParent } from "./embed";
import ChatCard from "./components/ChatCard";
import Icon from "../../shared/Icon";
import ThemeToggle from "../../shared/ThemeToggle";
import "./styles/app.css";

export default function App() {
  const chat = useChat();
  // the admin's texts when they arrive; the page's own texts until then
  const [language,setLanguage] = useState(() => {try {const l=localStorage.getItem("polychat-language"); return ["en","fr","ar","darija"].includes(l) ? l : "en";} catch {return "en";}});
  const STRINGS=localized(language);
  const texts = useSettings(STRINGS);
  const languageControl = <LanguageSelect value={language} onChange={value=>{setLanguage(value);try{localStorage.setItem("polychat-language",value);}catch{}}}/>;
  const embedded = useRef(isEmbedded()).current;

  useEmbedEvents(embedded, chat.messages);

  const card = (
    <ChatCard
      messages={chat.messages}
      waiting={chat.waiting}
      mode={chat.mode}
      onSend={chat.send}
      onRetry={chat.retry}
      onRate={chat.rate}
      onNewChat={chat.newChat}
      onClose={embedded ? () => notifyParent("close") : undefined}
      texts={texts}
      languageControl={embedded ? languageControl : undefined}
    />
  );

  return (
    <LocaleContext.Provider value={{strings:STRINGS}}><div className={embedded ? "page page-embed" : "page"} dir={STRINGS.dir} lang={STRINGS.locale}>
      {!embedded && (
        <header className="topbar">
          <h1><img src="/brand/polychat-logo.svg" alt={STRINGS.title} /></h1>
          <div className="topbar-actions">
            {languageControl}<ThemeToggle />
            <button className="new-chat-button" onClick={chat.newChat}>
              <Icon name="plus" /> {STRINGS.newChat}
            </button>
          </div>
        </header>
      )}
      <main className="workspace">{card}</main>
    </div></LocaleContext.Provider>
  );
}

// Embed mode only: a transparent page, Esc asks the widget to close (the key never
// reaches the store page while focus is in the iframe), and every new bot reply is
// announced so the widget can show its unread dot. Replies restored from storage
// on load are not new.
function useEmbedEvents(embedded, messages) {
  const seen = useRef(messages.length);

  useEffect(() => {
    if (!embedded) return undefined;
    document.documentElement.classList.add("embed");
    function onKeyDown(event) {
      if (event.key === "Escape") notifyParent("close");
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.documentElement.classList.remove("embed");
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [embedded]);

  useEffect(() => {
    const fresh = messages.slice(seen.current);
    seen.current = messages.length;
    if (embedded && fresh.some((m) => m.role === "bot" && !m.greeting)) notifyParent("message");
  }, [embedded, messages]);
}
