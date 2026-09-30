'use client';

import { useEffect, useRef } from 'react';
import { getQueryContext } from '@/lib/urlContext';
import type { AvatarContext } from '@/types';

interface MktoForm {
  onSuccess: (handler: (values: Record<string, unknown>, followUpUrl: string) => boolean | void) => void;
  onValidate: (handler: (isValid: boolean) => void) => void;
}

declare global {
  interface Window {
    MktoForms2?: {
      loadForm: (
        baseUrl: string,
        munchkinId: string,
        formId: number,
        callback?: (form: MktoForm) => void,
      ) => void;
    };
  }
}

const MARKETO_BASE_URL = '//info.thoughtworks.com';
const MARKETO_MUNCHKIN_ID = '199-QDE-291';
// Same form fields on both — only the destination form (and its Marketo program) differs per platform.
const MARKETO_FORM_ID_AIWORKS = 14476;
const MARKETO_FORM_ID_AGENTWORKS = 14659;
const MARKETO_SCRIPT_SRC = '//info.thoughtworks.com/js/forms2/js/forms2.min.js';
const FORM_NAME = 'Contact Form';

type FormEvent = 'form start' | 'form submit' | 'form error';

function pushFormEvent(event: FormEvent, formId: number, extra: Record<string, unknown> = {}) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (window as any).adobeDataLayer?.push({
    event,
    form: { formName: FORM_NAME, formId: String(formId), ...extra },
  });
}

/** Marketo flags invalid fields with .mktoInvalid and renders the message in
 *  .mktoErrorMsg — collect both so the error event says what went wrong. */
function collectValidationErrors(root: HTMLElement | null) {
  if (!root) return { errorFields: '', errorMessage: '' };
  const fields = Array.from(root.querySelectorAll<HTMLInputElement>('.mktoInvalid'))
    .map((el) => el.name || el.id)
    .filter(Boolean);
  const messages = Array.from(root.querySelectorAll('.mktoErrorMsg'))
    .map((el) => el.textContent?.trim())
    .filter(Boolean);
  return { errorFields: fields.join('|'), errorMessage: messages.join('|') };
}

interface MarketoContactFormProps {
  onSuccess?: () => void;
  /** Overrides the URL-derived context (e.g. with the scene's active product
   *  at the moment a "contact an architect" card was tapped). Falls back to
   *  getQueryContext() when omitted, matching every existing call site. */
  context?: AvatarContext;
}

export function MarketoContactForm({ onSuccess, context }: MarketoContactFormProps) {
  const formId = (context ?? getQueryContext()) === 'aiworks' ? MARKETO_FORM_ID_AIWORKS : MARKETO_FORM_ID_AGENTWORKS;
  const initialized = useRef(false);
  const started = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    const loadForm = () => {
      window.MktoForms2?.loadForm(
        MARKETO_BASE_URL,
        MARKETO_MUNCHKIN_ID,
        formId,
        (form) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (window as any).adobeDataLayer?.push({
            event: 'link click',
            content: {
              eventAction: 'Contact Form',
              eventCategory: 'Form',
              eventDestination: '',
              eventLabel: 'Form loaded',
            },
          });

          form.onValidate((isValid) => {
            if (isValid) return;
            // Marketo applies .mktoInvalid / .mktoErrorMsg right after the
            // validate callback — read them on the next tick.
            setTimeout(() => {
              pushFormEvent('form error', formId, collectValidationErrors(containerRef.current));
            }, 0);
          });

          form.onSuccess(() => {
            pushFormEvent('form submit', formId);
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (window as any).adobeDataLayer?.push({
              event: 'link click',
              content: {
                eventAction: 'Contact Form',
                eventCategory: 'Form',
                eventDestination: '',
                eventLabel: 'Form submitted',
              },
            });
            onSuccess?.();
            return false;
          });
        },
      );
    };

    if (window.MktoForms2) {
      loadForm();
      return;
    }

    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${MARKETO_SCRIPT_SRC}"]`,
    );
    if (existing) {
      existing.addEventListener('load', loadForm);
      return () => existing.removeEventListener('load', loadForm);
    }

    const script = document.createElement('script');
    script.src = MARKETO_SCRIPT_SRC;
    script.async = true;
    script.addEventListener('load', loadForm);
    document.body.appendChild(script);
  }, [formId]);

  // First interaction with any field counts as a form start — once per mount.
  const handleFocus = () => {
    if (started.current) return;
    started.current = true;
    pushFormEvent('form start', formId);
  };

  return (
    <div className="aiworks-mkto" ref={containerRef} onFocus={handleFocus}>
      <form id={`mktoForm_${formId}`} />
    </div>
  );
}
