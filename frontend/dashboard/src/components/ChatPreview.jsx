import {safeLogo,brandStyle} from "../../../shared/brand";
import STRINGS from "../strings";

const T = STRINGS.settings;

function Bubble({ children }) {
  return <p className="chat-mock__bubble" dir="auto">{children}</p>;
}

// A small drawing of the customer chat page with the texts as they are in the
// form, not as saved: the bot name in the header, the welcome message, then the
// handoff and error replies as labelled examples. A text the API did not
// return is left out.
export default function ChatPreview({ values }) {
  const name = values.bot_name;
  const examples = [
    ["handoff_notice", T.previewHandoff],
    ["error_message", T.previewError],
  ].filter(([key]) => values[key] !== undefined);
  return (
    <section className="card preview" aria-labelledby="preview-title">
      <h2 className="card__title" id="preview-title">{T.previewTitle}</h2>
      <p className="preview__help">{T.previewHelp}</p>
      <div className="chat-mock" style={brandStyle(values.primary_color)}>
        {name !== undefined && (
          <div className="chat-mock__head">
            <img className="chat-mock__avatar" src={safeLogo(values.logo_url) ?? "/brand/polychat-icon.svg"} referrerPolicy="no-referrer" alt="" />
            <span className="chat-mock__name" dir="auto">{name}{values.store_name && <small style={{display:"block"}}>{values.store_name}</small>}</span>
          </div>
        )}
        <div className="chat-mock__body">
          {values.welcome_message !== undefined && <Bubble>{values.welcome_message}</Bubble>}
          {examples.length > 0 && (
            <div className="chat-mock__examples">
              {examples.map(([key, label]) => (
                <div key={key} className="chat-mock__example">
                  <span className="chat-mock__label">{label}</span>
                  <Bubble>{values[key]}</Bubble>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
