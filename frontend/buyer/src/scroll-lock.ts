import { createContext } from 'react';

// Lets something on a page (the floor plan being pinched) hold the page still while the fingers are on it.
export const ScrollLock = createContext<(locked: boolean) => void>(() => {});
