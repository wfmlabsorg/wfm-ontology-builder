/// <reference types="vite/client" />
declare const __COMMIT__: string;
declare module "*.ttl?raw" { const text: string; export default text; }
declare module "*.svg?raw" { const text: string; export default text; }
declare module "shacl-engine";
