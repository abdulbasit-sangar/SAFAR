/**
 * Shared presentation shell for the auth flows (Login, Register, Manager
 * Register, Forgot/Reset Password). Pulls the repeated centered-card
 * layout, step heading, and error-banner markup that used to be copied
 * into each page into one place. No auth logic lives here   every page
 * still owns its own state, validation, and API calls.
 */
export const AuthShell = ({ children }) => (
  <div className="min-h-screen min-h-dvh flex items-center justify-center px-4 py-14 sm:py-16">
    <div className="w-full max-w-sm">{children}</div>
  </div>
);

export const AuthHeading = ({ eyebrow, title, subtitle, compact = false }) => (
  <div className={compact ? "mb-3.5 text-start" : "mb-8 text-center"}>
    {eyebrow && !compact && (
      <p className="font-mono text-xs text-brass uppercase tracking-widest mb-2">
        {eyebrow}
      </p>
    )}
    <h1
      className={`font-display font-semibold text-bone ${
        compact ? "text-[19px] leading-snug" : "text-4xl"
      }`}
    >
      {title}
    </h1>
    {subtitle && (
      <p
        className={`text-ash leading-relaxed ${
          compact ? "mt-1 text-xs" : "mt-2 text-sm"
        }`}
      >
        {subtitle}
      </p>
    )}
  </div>
);

export const AuthCardPanel = ({ children, className = "", flat = false }) =>
  flat ? (
    <div className={className}>{children}</div>
  ) : (
    <div
      className={`glass-panel-strong rounded-premium-lg p-6 sm:p-8 ${className}`}
    >
      {children}
    </div>
  );

export const AuthFormError = ({ messages, children }) => {
  if (!messages?.length && !children) return null;
  return (
    <div
      role="alert"
      className="bg-danger/8 border border-danger/25 rounded-md px-3 py-2.5 space-y-1"
    >
      {messages?.map((msg, i) => (
        <p key={i} className="text-danger text-xs leading-relaxed">
          {msg}
        </p>
      ))}
      {children}
    </div>
  );
};

export const AuthFootnote = ({ children, compact = false }) => (
  <p
    className={`text-center text-ash text-xs leading-relaxed ${
      compact ? "mt-3.5" : "mt-6"
    }`}
  >
    {children}
  </p>
);
