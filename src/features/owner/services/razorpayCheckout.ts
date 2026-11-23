export type RazorpayCheckoutConstructor = new (options: Record<string, unknown>) => { open(): void };

const scriptUrl = 'https://checkout.razorpay.com/v1/checkout.js';
let pending: Promise<RazorpayCheckoutConstructor> | undefined;

/** Load only after an authorized organization checkout action, never on page mount. */
export function loadOrganizationCheckout(): Promise<RazorpayCheckoutConstructor> {
  if (typeof window === 'undefined') return Promise.reject(new Error('Checkout requires a browser.'));
  const checkoutWindow = window as Window & { Razorpay?: RazorpayCheckoutConstructor };
  if (checkoutWindow.Razorpay) return Promise.resolve(checkoutWindow.Razorpay);
  if (pending) return pending;

  pending = new Promise<RazorpayCheckoutConstructor>((resolve, reject) => {
    let script = document.querySelector<HTMLScriptElement>(`script[src="${scriptUrl}"]`);
    const created = !script;
    script ??= document.createElement('script');
    const checkoutScript = script;
    const finish = (error?: Error) => {
      clearTimeout(timeout);
      checkoutScript.removeEventListener('load', onLoad);
      checkoutScript.removeEventListener('error', onError);
      if (error) {
        if (created) checkoutScript.remove();
        reject(error);
      } else if (checkoutWindow.Razorpay) {
        resolve(checkoutWindow.Razorpay);
      } else {
        if (created) checkoutScript.remove();
        reject(new Error('Organization checkout could not be initialized. Please retry.'));
      }
    };
    const onLoad = () => finish();
    const onError = () => finish(new Error('Unable to load organization checkout. Please retry.'));
    const timeout = setTimeout(() => finish(new Error('Organization checkout timed out. Please retry.')), 15_000);
    checkoutScript.addEventListener('load', onLoad);
    checkoutScript.addEventListener('error', onError);
    if (created) {
      checkoutScript.src = scriptUrl;
      checkoutScript.async = true;
      document.body.appendChild(checkoutScript);
    }
  }).catch((error: unknown) => {
    pending = undefined;
    throw error;
  });
  return pending;
}
