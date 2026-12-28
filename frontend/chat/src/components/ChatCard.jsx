import { useRef, useSyncExternalStore } from "react";
import {safeLogo, brandStyle} from "../../../shared/brand";
import Icon from "../../../shared/Icon";
import ThemeToggle from "../../../shared/ThemeToggle";
import DEFAULT from "../strings";
import { useLocale } from "../locale";
import MessageList from "./MessageList";
import ModeBanner from "./ModeBanner";
import Composer from "./Composer";
import OrderTracking from "./OrderTracking";
import { FALLBACK_TEXTS } from "../useSettings";

function watchConnection(update) {
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
  return () => {
    window.removeEventListener("online", update);
    window.removeEventListener("offline", update);
  };
}

export default function ChatCard({ messages, waiting, mode = "bot", onSend, onRetry, onRate, onNewChat, onClose, texts = FALLBACK_TEXTS, languageControl }) {
  const { strings: STRINGS } = useLocale();
  const inputRef = useRef(null);
  const connected = useSyncExternalStore(watchConnection, () => navigator.onLine);
  const last = messages.at(-1);
  const available = connected && last?.role !== "error" && last?.kind !== "error" &&
    (texts.loaded || (last?.role === "bot" && !last.greeting));

  function askTopic(question) {
    onSend(question);
    inputRef.current?.focus({ preventScroll: true });
  }

  return (
    <section className="card card-chat" aria-label={STRINGS.title} style={brandStyle(texts.primaryColor)}>
      <header className="chat-header">
        <img className="avatar" src={safeLogo(texts.logoUrl) ?? "/brand/polychat-icon.svg"} referrerPolicy="no-referrer" alt={onClose ? STRINGS.title : ""} />
        <div className="chat-header-text">
          <h2 dir="auto">{texts.botName}</h2>
          <p dir="auto">{STRINGS.brand(texts.storeName ?? "MoroccoTech")}</p>
        </div>
        {mode === "bot" && (available || waiting) && (
          <span className={waiting ? "presence busy" : "presence"} aria-hidden="true">
            {waiting ? STRINGS.typing + "…" : STRINGS.online}
          </span>
        )}
        {onClose && (
          <>
            {languageControl}<ThemeToggle />
            <button className="new-chat-button" onClick={onNewChat} aria-label={STRINGS.newChat} title={STRINGS.newChat}>
              <Icon name="plus" />
            </button>
            <button className="close-button" onClick={onClose} aria-label={STRINGS.closeChat}>−</button>
          </>
        )}
      </header>
      <ModeBanner mode={mode} notice={texts.waitingNotice} />
      <MessageList mode={mode} onSend={askTopic} messages={messages} waiting={waiting} onRetry={onRetry} onRate={onRate} texts={texts} />
      <OrderTracking />
      <Composer inputRef={inputRef} botName={texts.botName} disabled={waiting} onSend={onSend} />
    </section>
  );
}
