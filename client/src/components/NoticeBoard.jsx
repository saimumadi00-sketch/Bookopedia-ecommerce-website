// FILE: components/NoticeBoard.jsx — reusable form building blocks for the sign-in, register, password and 404 pages.
// Design patterns:
//   - Composite / Container component: <NoticeBoard> is a frame; each page puts its own form inside (children) and links (footer).
//   - Custom Hook (logic reuse): useSubmit() holds the busy/error/done state machine once, so every form behaves the same.
//   - Presentational components: <Field> and <FormAlert> only display what they are given.
// Connected to: pages/Login.jsx, Register.jsx, ForgotPassword.jsx, ResetPassword.jsx (all four parts), pages/NotFound.jsx (NoticeBoard).
//   Errors come from lib/AuthService.js as ApiError (lib/api.js): .message for the top alert, .fields for per-field messages.

// useState keeps the form's submission state.
import { useState } from 'react';

/** A riveted notice board on the marigold field: auth forms and "not found" notices. */
// NoticeBoard: the visual frame (a board with four painted screws) holding a title, optional intro, content and footer.
export function NoticeBoard({ title, lede, children, footer }) {
  // Return the markup.
  return (
    // A section labelled by the heading below (screen readers announce the title for the region).
    <section className="notice-field" aria-labelledby="board-title">
      {/* Centred, width-limited wrapper. */}
      <div className="container">
        {/* The board itself (narrow variant suits forms). */}
        <div className="notice notice--narrow">
          {/* Four decorative screws, one per corner; aria-hidden hides them from screen readers. */}
          <span className="notice__screw notice__screw--tl" aria-hidden="true" />
          <span className="notice__screw notice__screw--tr" aria-hidden="true" />
          <span className="notice__screw notice__screw--bl" aria-hidden="true" />
          <span className="notice__screw notice__screw--br" aria-hidden="true" />
          {/* The page heading; its id is what aria-labelledby refers to. */}
          <h1 id="board-title" className="notice__title">{title}</h1>
          {/* Optional introduction line, rendered only when provided. */}
          {lede && <p className="board__lede">{lede}</p>}
          {/* The page's own content (usually a <form>). */}
          {children}
          {/* Optional footer links (e.g. "Forgot your password?"). */}
          {footer && <div className="board__footer">{footer}</div>}
        </div>
      </div>
    </section>
  );
}

// Field: an accessible labelled input with an optional hint and error message. Any extra props (type, required…) pass to <input>.
export function Field({ name, label, error, hint, ...input }) {
  // Unique id so the <label> and messages can point at the input.
  const id = `field-${name}`;
  // aria-describedby lists the hint and error ids, so screen readers read them with the input; undefined when neither exists.
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  // Return the markup.
  return (
    // Wrapper used by CSS for spacing.
    <div className="field">
      {/* Clicking the label focuses the input (htmlFor = id). */}
      <label htmlFor={id} className="field__label">{label}</label>
      {/* Optional guidance text. */}
      {hint && <p id={`${id}-hint`} className="field__hint">{hint}</p>}
      {/* The input: aria-invalid marks it red for assistive tech when there is an error; {...input} spreads the remaining props. */}
      <input id={id} name={name} className="field__input" aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...input} />
      {/* The field's error message from the server or validation. */}
      {error && <p id={`${id}-error`} className="field__error">{error}</p>}
    </div>
  );
}

// FormAlert: a message box at the top of a form. tone 'error' uses role="alert" (read out immediately); 'ok' uses role="status".
export function FormAlert({ tone = 'error', children }) {
  // The CSS class picks the colour (form-alert--error / form-alert--ok).
  return <p className={`form-alert form-alert--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>{children}</p>;
}

/** Wraps a form submit: busy flag, a top message, per-field messages from the API, and the result. */
// useSubmit(action): returns [state, submit]. Pass submit to <form onSubmit>; action receives the form values as an object.
export function useSubmit(action) {
  // busy: request in flight; error: top message; fields: per-field messages; done: the action's result on success.
  const [state, setState] = useState({ busy: false, error: null, fields: {}, done: null });
  // The submit handler.
  const submit = async (e) => {
    // Stop the browser's full-page form submission.
    e.preventDefault();
    // Read every named input into { email: '...', password: '...' }.
    const body = Object.fromEntries(new FormData(e.currentTarget));
    // Enter the busy state and clear old messages.
    setState({ busy: true, error: null, fields: {}, done: null });
    // Run the action and catch failures.
    try {
      // e.g. login(body) or register(body) from lib/auth.jsx.
      const done = await action(body);
      // Success: store the result (or true if the action returned nothing).
      setState({ busy: false, error: null, fields: {}, done: done ?? true });
    // Failure: show what went wrong.
    } catch (err) {
      // Per-field messages from ApiError, if any.
      const fields = err.fields ?? {};
      // With field errors, use a general top message; otherwise show the error's own message.
      const error = Object.keys(fields).length ? 'Please fix the fields marked below.' : err.message;
      // Leave the busy state with the messages.
      setState({ busy: false, error, fields, done: null });
    }
  };
  // Hook result: [state, submit].
  return [state, submit];
}
