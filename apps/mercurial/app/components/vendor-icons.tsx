export function GoogleIcon({ size = 18 }: { size?: number }) {
  return (
    <svg aria-hidden="true" className="vendor-icon" data-vendor="google" height={size} viewBox="0 0 24 24" width={size}>
      <path
        d="M21.35 12.27c0-.68-.06-1.34-.17-1.97H12v3.73h5.23a4.47 4.47 0 0 1-1.94 2.93v2.44h3.14c1.84-1.69 2.92-4.18 2.92-7.13Z"
        fill="#4285F4"
      />
      <path
        d="M12 21.75c2.63 0 4.84-.87 6.45-2.35l-3.14-2.44c-.87.58-1.98.92-3.31.92-2.54 0-4.69-1.71-5.46-4.01H3.29v2.52A9.74 9.74 0 0 0 12 21.75Z"
        fill="#34A853"
      />
      <path
        d="M6.54 13.87a5.86 5.86 0 0 1 0-3.74V7.61H3.29a9.76 9.76 0 0 0 0 8.78l3.25-2.52Z"
        fill="#FBBC05"
      />
      <path
        d="M12 6.12c1.43 0 2.71.49 3.72 1.45l2.79-2.79C16.84 3.2 14.63 2.25 12 2.25a9.74 9.74 0 0 0-8.71 5.36l3.25 2.52c.77-2.3 2.92-4.01 5.46-4.01Z"
        fill="#EA4335"
      />
    </svg>
  );
}

export function GmailIcon({ size = 18 }: { size?: number }) {
  return (
    <svg aria-hidden="true" className="vendor-icon" data-vendor="gmail" height={size} viewBox="0 0 24 24" width={size}>
      <path d="M1.5 6.5 12 13.5 22.5 6.5V5A1.5 1.5 0 0 0 21 3.5H3A1.5 1.5 0 0 0 1.5 5Z" fill="#EA4335" />
      <path d="M1.5 6.5V19A1.5 1.5 0 0 0 3 20.5h4.5V9.75L1.5 6.5Z" fill="#4285F4" />
      <path d="M22.5 6.5 18 9.75V20.5H21A1.5 1.5 0 0 0 22.5 19Z" fill="#34A853" />
      <path d="M7.5 20.5h9V9.75L12 13.5 7.5 9.75Z" fill="#C5221F" />
    </svg>
  );
}
