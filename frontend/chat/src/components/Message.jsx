import {safeLogo} from "../../../shared/brand";
import Icon from "../../../shared/Icon";
import DEFAULT from "../strings";
import { useLocale } from "../locale";
import ProductCards from "./ProductCards";



// One chat bubble plus a small "sender · time" line under it.
// The text is a normal React child, so HTML in a reply is shown as text.
// dir="auto" lets the browser pick left-to-right or right-to-left per message.
// A handoff or error reply from the server looks different (data-kind, see
// app.css) but adds no text: the reply itself already says what happened.
// The first bubble (greeting) shows the welcome setting.
// A bot reply the server stored (not the greeting, an error or a team member's
// message) gets 👍 and 👎 buttons when `onRate` is given; pressing the chosen one
// again takes the rating back.
function Rating({ message, onRate }) {
  const { strings: STRINGS } = useLocale();
  return (
    <>
      <span className="rating" role="group" aria-label={STRINGS.rateLabel}>
        {[
          ["up", STRINGS.rateUp],
          ["down", STRINGS.rateDown],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            className="rating-button"
            aria-label={label}
            title={label}
            aria-pressed={message.rating === value}
            onClick={() => onRate(message.id, value)}
          >
            <Icon name={value} />
          </button>
        ))}
      </span>
      {message.ratingFailed && (
        <span className="rating-failed" role="status">
          {STRINGS.rateFailed}
        </span>
      )}
    </>
  );
}

export default function Message({ message, restored, botName = DEFAULT.botName, welcome = DEFAULT.greeting, logoUrl, onRate }) {
  const { strings: STRINGS } = useLocale();
  const timeFormat = new Intl.DateTimeFormat(STRINGS.locale, {hour:"2-digit",minute:"2-digit",hour12:false});
  const fromUser = message.role === "user";
  const sender = fromUser ? STRINGS.you : message.byAdmin ? STRINGS.supportTeam : botName;
  const kind = !fromUser && (message.kind === "handoff" || message.kind === "error") ? message.kind : null;
  const messageText = kind === "handoff" && message.text === DEFAULT.handoffNotice ? STRINGS.handoffNotice :
    kind === "error" && message.text === "Sorry, something went wrong on our side. Please try again in a moment, or start a new chat." && STRINGS.locale !== "en" ? STRINGS.errorText : message.text;
  const ratable =
    Boolean(onRate) && !fromUser && !message.greeting && !message.byAdmin && Boolean(message.serverId) && message.kind !== "error";

  return (
    <li
      data-restored={restored || undefined}
      className={`message ${fromUser ? "message-user" : "message-bot"}`}
      {...(kind ? { "data-kind": kind } : {})}
    >
      {!fromUser && !message.byAdmin && (
        <img className="avatar" src={safeLogo(logoUrl) ?? "/brand/polychat-icon.svg"} referrerPolicy="no-referrer" alt="" />
      )}
      <p className="bubble" dir="auto">
        {message.greeting ? welcome : fromUser ? message.text : (
          <span className="reply-text">{messageText}</span>
        )}
      </p>
      {!fromUser && !message.byAdmin && message.kind === "normal" && <ProductCards products={message.products} />}
      <span className="message-meta">
        {sender} · {timeFormat.format(new Date(message.time))}
        {fromUser && message.serverId && <span className="checks" aria-label={STRINGS.sent}>✓✓</span>}
        {ratable && <Rating message={message} onRate={onRate} />}
      </span>
    </li>
  );
}
