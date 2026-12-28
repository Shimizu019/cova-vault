import { Delete, Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';

interface EntryProps {
  pinLength: number;
  value: string;
  onChange: (value: string) => void;
  invalid: boolean;
}

export function UnlockEntry({ pinLength, value, onChange, invalid }: EntryProps) {
  const [visible, setVisible] = useState(false);
  const boxes = pinLength <= 6;
  const input = (
    <input
      id="unlock-entry"
      type={visible ? 'text' : 'password'}
      inputMode="none"
      maxLength={pinLength}
      autoComplete="off"
      autoCapitalize="none"
      spellCheck={false}
      placeholder="Enter PIN"
      aria-invalid={invalid}
      aria-describedby="unlock-status"
      value={value}
      onChange={(event) => onChange(event.target.value.replace(/\D/g, '').slice(0, pinLength))}
    />
  );

  return (
    <>
      <div className="entry-heading cova-mono">
        <label htmlFor="unlock-entry">Access PIN</label>
        <span>{pinLength}-digit</span>
      </div>
      <div className="entry-grid">
        {boxes ? (
          <div className="pin-slots" style={{ gridTemplateColumns: `repeat(${pinLength}, minmax(0, 1fr))` }}>
            {input}
            {Array.from({ length: pinLength }, (_, index) => (
              <span key={index} aria-hidden="true" className={index === value.length ? 'current' : ''}>
                {value[index] && (visible ? value[index] : '•')}
              </span>
            ))}
          </div>
        ) : input}
        <button
          className="reveal"
          type="button"
          aria-label={`${visible ? 'Hide' : 'Show'} PIN`}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
        <div className="keypad" role="group" aria-label="PIN keypad">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 'Clear', 0, 'Delete'].map((key) => (
            <button
              type="button"
              key={key}
              aria-label={key === 'Delete' ? 'Delete last digit' : undefined}
              onClick={() => {
                if (key === 'Clear') onChange('');
                else if (key === 'Delete') onChange(value.slice(0, -1));
                else if (value.length < pinLength) onChange(value + key);
              }}
            >
              {key === 'Delete' ? <Delete size={20} /> : key}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
