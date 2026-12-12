import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

// Keep the initial page aligned with the native theme and allow browser zoom.
export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: 'html,body{-webkit-text-size-adjust:100%;text-size-adjust:100%;background:#FDECF3}input,select,textarea{font-size:16px}' }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
