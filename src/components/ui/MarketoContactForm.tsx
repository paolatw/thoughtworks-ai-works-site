'use client';

import { useEffect, useRef } from 'react';
import { getQueryContext } from '@/lib/urlContext';
import type { AvatarContext } from '@/types';

interface MktoForm {
  onSuccess: (handler: (values: Record<string, unknown>, followUpUrl: string) => boolean | void) => void;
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

          form.onSuccess(() => {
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

  return (
    <div className="aiworks-mkto">
      <form id={`mktoForm_${formId}`} />
    </div>
  );
}
