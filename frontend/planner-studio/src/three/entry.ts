// The 3D part of the Planner Studio, a separate bundle (three.js and the models are large): loaded only when the person opens 3D
// or shares a design (the share picture holds a 3D view).
import { shareCard } from './share.ts';
import { vastuReport } from './report.ts';
import { createViewer } from './viewer3d.ts';

declare global { interface Window { Studio3D?: { createViewer: typeof createViewer; shareCard: typeof shareCard; vastuReport: typeof vastuReport } } }
window.Studio3D = { createViewer, shareCard, vastuReport };
window.dispatchEvent(new Event('studio3d-ready'));
