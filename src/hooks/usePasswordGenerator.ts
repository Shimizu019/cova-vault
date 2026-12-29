import { useState } from 'react';
import { useUIStore } from '@store';
import { calculatePasswordStrength } from '@lib/utils';
import { secureCopy } from '@lib/utils/clipboard';

import { allCharacters, generatePassword, type GeneratorOptions } from '@lib/crypto/passwordGenerator';

export function usePasswordGenerator() {
  const { addToast } = useUIStore();
  const [length, updateLength] = useState(20);
  const [options, setOptions] = useState(allCharacters);
  const [password, setPassword] = useState(() => generatePassword(20));
  const [copied, setCopied] = useState(false);
  const strength = calculatePasswordStrength(password);

  function regenerate(size: number, types: GeneratorOptions) {
    setPassword(generatePassword(size, types));
    setCopied(false);
  }

  const setLength = (size: number) => {
    updateLength(size);
    regenerate(size, options);
  };

  const toggle = (key: keyof GeneratorOptions) => {
    const next = { ...options, [key]: !options[key] };
    if (!Object.values(next).some(Boolean)) {
      addToast('Keep at least one character type selected.', 'info');
      return;
    }
    setOptions(next);
    regenerate(length, next);
  };

  const handleCopy = async () => {
    try {
      await secureCopy(password);
    } catch {
      addToast('Could not copy the password. Check clipboard access.', 'error');
      return;
    }
    setCopied(true);
    addToast('Password copied to clipboard', 'success');
    setTimeout(() => setCopied(false), 2000);
  };

  return {
    length, setLength,
    options, toggle,
    password, strength,
    copied, refresh: () => regenerate(length, options), handleCopy,
  };
}