import { useEffect, useRef, useState } from 'react';
import { readPesos } from './walletView';
import { formatPHP } from '@lib/utils';

// Keep the caret on the same digit when grouping changes and let users type
// over the padded decimals without having to select them first.
function beforeEdit(event: InputEvent) {
  const field = event.currentTarget;
  if (!(field instanceof HTMLInputElement) || !field.value || event.isComposing || !field.validity.valid) return;
  const { value, selectionStart: i, selectionEnd: end } = field;
  const point = value.indexOf('.');
  if (i === null || i !== end || point < 0) return;

  if (event.inputType === 'insertText') {
    if (event.data === '.') {
      event.preventDefault();
      field.setSelectionRange(point + 1, point + 1);
    } else if (i > point && /^\d$/.test(event.data ?? '')) {
      if (i < value.length) field.setSelectionRange(i, i + 1);
      else event.preventDefault();
    }
  } else if (event.inputType === 'deleteContentBackward') {
    if (i === point + 1) {
      event.preventDefault();
      field.setSelectionRange(point, point);
    } else if (value[i - 1] === ',') field.setSelectionRange(i - 2, i);
  } else if (event.inputType === 'deleteContentForward') {
    if (i === point) {
      event.preventDefault();
      field.setSelectionRange(point + 1, point + 1);
    } else if (value[i] === ',') field.setSelectionRange(i, i + 2);
  }
}

export function PesoInput({ starting = false }: { starting?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const el = input.current;
    el?.addEventListener('beforeinput', beforeEdit);
    return () => el?.removeEventListener('beforeinput', beforeEdit);
  }, []);

  function format(field: HTMLInputElement, action: string) {
    const prefix = field.value.slice(0, field.selectionStart ?? 0).replace(/[₱\s,]/g, '');
    const raw = field.value.trim().replace(/^₱\s*/, '');
    const editing = action === 'insertText' || action.startsWith('delete');
    field.setCustomValidity('');
    setError('');
    if (!raw || (!prefix && raw === '.00' && action.startsWith('delete'))) {
      field.value = '';
      return;
    }
    try {
      const amount = readPesos(raw === '.' ? '0.' : editing ? raw.replaceAll(',', '') : raw);
      const formatted = formatPHP(amount).slice(1);
      let next = formatted.indexOf('.');
      const typedPoint = prefix.indexOf('.');
      if (typedPoint >= 0) next += Math.min(3, prefix.length - typedPoint);
      else {
        let remaining = raw.split('.')[0].replaceAll(',', '').length - prefix.length;
        while (next > 0 && remaining > 0) {
          if (formatted[--next] !== ',') remaining--;
        }
      }
      field.value = formatted;
      field.setSelectionRange(next, next);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Check the amount.';
      field.setCustomValidity(message);
      setError(message);
    }
  }

  return (
    <label>
      {starting ? 'Starting balance (₱)' : 'Amount (₱)'}
      <input ref={input} type="text" name="amount" inputMode="decimal" placeholder="0.00" autoComplete="off"
        id={starting ? 'wallet-amount' : 'transaction-amount'} required={!starting}
        aria-invalid={!!error} aria-describedby={error ? 'amount-error' : undefined}
        onInput={event => {
          const native = event.nativeEvent;
          if (native instanceof InputEvent && !native.isComposing) format(event.currentTarget, native.inputType || '');
        }}
        onCompositionEnd={event => format(event.currentTarget, '')} />
      {error && <span className="wallet-error" role="alert" id="amount-error">{error}</span>}
    </label>
  );
}
