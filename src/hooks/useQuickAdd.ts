import { useLocation, useNavigationType } from 'react-router-dom';

// Only a fresh Quick Add selection opens a form. Revisiting its history
// entry via Back, Forward or reload should just show the destination.
export function useQuickAdd() {
  const { state } = useLocation();
  const navigation = useNavigationType();
  return navigation === 'PUSH' && state?.quickAdd === true;
}
