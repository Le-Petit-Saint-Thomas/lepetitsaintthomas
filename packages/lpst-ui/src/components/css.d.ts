// The Vite/Astro apps consuming this lib handle CSS imports natively;
// this shim keeps the lib's standalone typecheck green.
declare module '*.css';
