// The 3D part of the Planner Studio, a separate bundle (three.js and the models are large): loaded only when the person opens 3D.
import { createViewer } from './viewer3d.ts';

declare global { interface Window { Studio3D?: { createViewer: typeof createViewer } } }
window.Studio3D = { createViewer };
window.dispatchEvent(new Event('studio3d-ready'));
