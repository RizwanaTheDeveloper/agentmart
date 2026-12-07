import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

// Root HTML for web. The viewport is locked so the page doesn't zoom or rescale on phones.
export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" />
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: 'html,body{-webkit-text-size-adjust:100%;text-size-adjust:100%;touch-action:manipulation;overscroll-behavior:none}input,select,textarea{font-size:16px}[role=button],[role=link],[role=menuitem],[role=tab]{transition:box-shadow .15s ease,filter .15s ease,background-color .15s ease,transform .1s ease;cursor:pointer}[role=button]:hover,[role=link]:hover,[role=tab]:hover{filter:brightness(1.1);box-shadow:0 4px 14px rgba(11,31,92,.2)}[role=menuitem]:hover{background-color:#E1EAF8}[role=button]:active,[role=link]:active{transform:scale(.98)}[aria-disabled=true]:hover,[aria-disabled=true]:active{filter:none;box-shadow:none;transform:none;cursor:not-allowed}html,body{background:#F0FDFA}' }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
