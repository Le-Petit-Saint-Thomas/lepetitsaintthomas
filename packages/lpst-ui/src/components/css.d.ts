// The Next.js apps consuming this lib handle CSS imports natively (via the
// `next` type declarations); this shim keeps the lib's standalone `tsc` green.
declare module '*.css';
