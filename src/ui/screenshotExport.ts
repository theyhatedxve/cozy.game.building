import { Capacitor, registerPlugin } from '@capacitor/core';

const androidExport = registerPlugin<{
  savePng(options: { filename: string; base64: string }): Promise<{ saved: boolean }>;
}>('ScreenshotExport');

export async function exportScreenshot(dataUrl: string, filename: string) {
  const prefix = 'data:image/png;base64,';
  if (!dataUrl.startsWith(prefix)) throw new Error('Could not read the screenshot.');
  if (Capacitor.getPlatform() === 'android') {
    const { saved } = await androidExport.savePng({ filename, base64: dataUrl.slice(prefix.length) });
    return saved ? 'Screenshot saved.' : 'Save canceled.';
  }

  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  return 'Screenshot download started.';
}
