// The system picker temporarily covers the app. Keep the normal idle deadline
// while it is open, then restore the shorter background lock on return.
let active = false;

export function isPickingFile() {
  return active;
}

export function beginFilePicker() {
  if (active) throw new Error('A file picker is already open.');
  active = true;
  function finish() {
    active = false;
    window.removeEventListener('focus', finish);
    document.removeEventListener('visibilitychange', onVisibility);
  }
  function onVisibility() {
    if (!document.hidden) finish();
  }
  window.addEventListener('focus', finish);
  document.addEventListener('visibilitychange', onVisibility);
  return finish;
}

export async function withFilePicker<T>(pick: () => Promise<T>): Promise<T> {
  const finish = beginFilePicker();
  try {
    return await pick();
  } finally {
    finish();
  }
}
