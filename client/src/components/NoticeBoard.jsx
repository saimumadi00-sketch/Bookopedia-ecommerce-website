import { useState } from 'react';

/** A riveted notice board on the marigold field: auth forms and "not found" notices. */
export function NoticeBoard({ title, lede, children, footer }) {
  return (
    <section className="notice-field" aria-labelledby="board-title">
      <div className="container">
        <div className="notice notice--narrow">
          <span className="notice__screw notice__screw--tl" aria-hidden="true" />
          <span className="notice__screw notice__screw--tr" aria-hidden="true" />
          <span className="notice__screw notice__screw--bl" aria-hidden="true" />
          <span className="notice__screw notice__screw--br" aria-hidden="true" />
          <h1 id="board-title" className="notice__title">{title}</h1>
          {lede && <p className="board__lede">{lede}</p>}
          {children}
          {footer && <div className="board__footer">{footer}</div>}
        </div>
      </div>
    </section>
  );
}

export function Field({ name, label, error, hint, ...input }) {
  const id = `field-${name}`;
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <div className="field">
      <label htmlFor={id} className="field__label">{label}</label>
      {hint && <p id={`${id}-hint`} className="field__hint">{hint}</p>}
      <input id={id} name={name} className="field__input" aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...input} />
      {error && <p id={`${id}-error`} className="field__error">{error}</p>}
    </div>
  );
}

export function FormAlert({ tone = 'error', children }) {
  return <p className={`form-alert form-alert--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>{children}</p>;
}

/** Wraps a form submit: busy flag, a top message, per-field messages from the API, and the result. */
export function useSubmit(action) {
  const [state, setState] = useState({ busy: false, error: null, fields: {}, done: null });
  const submit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    setState({ busy: true, error: null, fields: {}, done: null });
    try {
      const done = await action(body);
      setState({ busy: false, error: null, fields: {}, done: done ?? true });
    } catch (err) {
      const fields = err.fields ?? {};
      const error = Object.keys(fields).length ? 'Please fix the fields marked below.' : err.message;
      setState({ busy: false, error, fields, done: null });
    }
  };
  return [state, submit];
}
