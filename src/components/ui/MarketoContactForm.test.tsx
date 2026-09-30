import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, act } from '@testing-library/react';

vi.mock('@/lib/urlContext', () => ({
  getQueryContext: vi.fn(() => 'aiworks'),
}));

import { MarketoContactForm } from './MarketoContactForm';

type Handlers = {
  onSuccess?: () => boolean | void;
  onValidate?: (isValid: boolean) => void;
};

function setupMarketo() {
  const handlers: Handlers = {};
  window.MktoForms2 = {
    loadForm: (_base, _munchkin, _id, cb) =>
      cb?.({
        onSuccess: (h) => { handlers.onSuccess = () => h({}, ''); },
        onValidate: (h) => { handlers.onValidate = h; },
      }),
  };
  return handlers;
}

function formEvents(name: string) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return ((window as any).adobeDataLayer as any[]).filter((e) => e.event === name);
}

describe('MarketoContactForm — adobeDataLayer form events', () => {
  beforeEach(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).adobeDataLayer = [];
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    delete window.MktoForms2;
  });

  it('pushes a single "form start" on the first field focus', () => {
    setupMarketo();
    const { container } = render(<MarketoContactForm />);
    const form = container.querySelector('form')!;
    const input = document.createElement('input');
    form.appendChild(input);

    fireEvent.focus(input);
    fireEvent.focus(input);

    expect(formEvents('form start')).toEqual([
      { event: 'form start', form: { formName: 'Contact Form', formId: '14476' } },
    ]);
  });

  it('pushes "form submit" when Marketo reports success', () => {
    const handlers = setupMarketo();
    render(<MarketoContactForm />);

    handlers.onSuccess?.();

    expect(formEvents('form submit')).toHaveLength(1);
  });

  it('pushes "form error" with the invalid fields and messages when validation fails', () => {
    const handlers = setupMarketo();
    const { container } = render(<MarketoContactForm />);
    const form = container.querySelector('form')!;
    form.innerHTML =
      '<input name="Email" class="mktoInvalid" /><div class="mktoErrorMsg">Must be valid email.</div>';

    handlers.onValidate?.(false);
    act(() => { vi.runAllTimers(); });

    expect(formEvents('form error')).toEqual([
      {
        event: 'form error',
        form: {
          formName: 'Contact Form',
          formId: '14476',
          errorFields: 'Email',
          errorMessage: 'Must be valid email.',
        },
      },
    ]);
  });

  it('does not push "form error" when validation passes', () => {
    const handlers = setupMarketo();
    render(<MarketoContactForm />);

    handlers.onValidate?.(true);
    act(() => { vi.runAllTimers(); });

    expect(formEvents('form error')).toHaveLength(0);
  });
});
