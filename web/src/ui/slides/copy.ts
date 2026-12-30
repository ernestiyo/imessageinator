/** Copies text and says so. Some browsers refuse when the page is not in front. */
export async function copyText(text: string, done: string, toast: (message: string, tone?: 'info' | 'error') => void): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
  } catch { toast('This browser did not allow copying. Click into the page and try again.', 'error'); }
}
