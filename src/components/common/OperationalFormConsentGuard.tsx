import React, { useCallback } from 'react';
import {
  isInsideConfirmedAction,
  useActionConfirmation,
} from '../../context/ActionConfirmationContext';
import type { OperationalModuleId } from '../../types/actionConfirmation';

interface OperationalFormConsentGuardProps {
  module: OperationalModuleId | string;
  children: React.ReactNode;
  className?: string;
}

const READ_ONLY_SUBMIT_PATTERN =
  /^(search|filter|lookup|track|find|verify\s+lookup|export|download|print|preview|unlock|sign\s*in|log\s*in|login|continue|next|back|previous|close|cancel)/i;

function extractSubmitActionLabel(form: HTMLFormElement, submitter: HTMLElement | null): string {
  const customAction =
    submitter?.getAttribute('data-consent-action') ||
    form.getAttribute('data-consent-action');
  if (customAction && customAction.trim()) {
    return customAction.trim();
  }

  const rawText = (
    submitter?.textContent ||
    submitter?.getAttribute('aria-label') ||
    form.querySelector<HTMLButtonElement>('button[type="submit"], input[type="submit"]')?.textContent ||
    ''
  )
    .replace(/\s+/g, ' ')
    .trim();

  if (rawText && rawText.length >= 3 && rawText.length <= 80) {
    return rawText.charAt(0).toLowerCase() + rawText.slice(1);
  }
  return 'submit these changes';
}

function isExemptForm(form: HTMLFormElement, submitter: HTMLElement | null): boolean {
  if (form.getAttribute('role') === 'search') return true;
  if (form.dataset.consentExempt === 'true' || form.dataset.consentHandled === 'true') return true;
  if (submitter?.dataset.consentExempt === 'true' || submitter?.dataset.consentHandled === 'true') {
    return true;
  }

  const submitLabel = (
    submitter?.textContent ||
    form.querySelector<HTMLButtonElement>('button[type="submit"]')?.textContent ||
    ''
  )
    .replace(/\s+/g, ' ')
    .trim();

  if (submitLabel && READ_ONLY_SUBMIT_PATTERN.test(submitLabel)) {
    return true;
  }

  // Never gate passcode / login unlock forms
  const formText = (form.textContent || '').toLowerCase();
  if (
    form.querySelector('input[type="password"]') &&
    /\b(unlock|sign\s*in|log\s*in|passcode|otp)\b/.test(formText) &&
    !/\b(create\s+staff|add\s+staff|onboard|register\s+rider|create\s+account)\b/.test(formText)
  ) {
    return true;
  }

  return false;
}

/**
 * Wraps operational portal workspaces to ensure any operational <form> submission
 * that hasn't already called confirmAction() explicitly still prompts for user
 * confirmation before mutating state or calling backend APIs.
 *
 * Strictly ignores search, filter, login/unlock, and already-handled forms.
 */
export const OperationalFormConsentGuard: React.FC<OperationalFormConsentGuardProps> = ({
  module,
  children,
  className,
}) => {
  const { confirmAction } = useActionConfirmation();

  const handleSubmitCapture = useCallback(
    (e: React.FormEvent<HTMLDivElement>) => {
      const target = e.target;
      if (!(target instanceof HTMLFormElement)) return;

      // Allow one-shot re-dispatch after user clicked YES
      if (target.dataset.consentApprovedOnce === 'true') {
        delete target.dataset.consentApprovedOnce;
        return;
      }

      // Skip if already executing inside an explicit confirmAction() handler
      if (isInsideConfirmedAction()) return;

      const nativeEvent = e.nativeEvent as SubmitEvent;
      const submitter =
        nativeEvent && 'submitter' in nativeEvent && nativeEvent.submitter instanceof HTMLElement
          ? nativeEvent.submitter
          : null;

      if (isExemptForm(target, submitter)) return;

      // Let native HTML5 constraint validation run first so invalid forms show validation instead of a popup
      if (!target.checkValidity()) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      const actionLabel = extractSubmitActionLabel(target, submitter);
      const targetModule = target.dataset.consentModule || module;
      const targetId = target.dataset.consentTargetId || undefined;

      void confirmAction({
        action: actionLabel,
        module: targetModule,
        targetId,
        silentSuccess: true,
        onConfirm: () => {
          target.dataset.consentApprovedOnce = 'true';
          if (submitter && typeof target.requestSubmit === 'function') {
            target.requestSubmit(submitter);
          } else if (typeof target.requestSubmit === 'function') {
            target.requestSubmit();
          } else {
            target.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
          }
        },
      });
    },
    [confirmAction, module]
  );

  return (
    <div onSubmitCapture={handleSubmitCapture} className={className}>
      {children}
    </div>
  );
};
