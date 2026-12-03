type ErrorContext = Record<string, string | number | boolean | undefined>;

/** Keep failures searchable in the webview console with a stable app prefix. */
export function reportError(area: string, error: unknown, context: ErrorContext = {}) {
  const detail = error instanceof Error ? error : new Error(String(error));
  console.error(`[Meowbit:${area}] ${detail.message}`, { error: detail, ...context });
}

export function installGlobalErrorReporting() {
  const onError = (event: ErrorEvent) => reportError('window', event.error ?? event.message, {
    file: event.filename, line: event.lineno, column: event.colno,
  });
  const onRejection = (event: PromiseRejectionEvent) => reportError('unhandled-promise', event.reason);
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
  return () => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
  };
}
