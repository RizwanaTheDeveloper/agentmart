// Filled in by scripts/build-planner-studio.mjs: model name → GLB file as base64 (frontend/planner-studio/models).
declare module 'virtual:models' { const models: Record<string, string>; export default models; }
// Filled in by the same script: buyer/assets/brand-logo.png (the iSmart Realty logo) as base64, for the share picture.
declare module 'virtual:brand' { const logo: string; export default logo; }
