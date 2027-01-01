import { forwardRef } from "react";
import clsx from "clsx";
import { Spinner } from "./Spinner.jsx";

const VARIANTS = {
  primary:
    "bg-brand text-white shadow-sm hover:bg-brand-dark hover:shadow-card active:bg-brand-dark",
  secondary:
    "bg-white/70 text-bone border border-card backdrop-blur-md hover:border-brass hover:text-brass-dark",
  ghost: "bg-transparent text-ash hover:text-bone hover:bg-graphite-800",
  glass: "glass-panel text-bone hover:bg-white/80",
  danger: "bg-danger text-white hover:brightness-110",
  soft: "border border-[#BFDBFE] !bg-[#EFF6FF] hover:!bg-[#DBEAFE] disabled:!bg-[#EFF6FF]",
};

const SIZES = {
  sm: "h-9 px-3.5 text-sm",
  // Admin action groups: 44px touch target on phones, compact 40px from sm up.
  admin: "h-11 px-4 text-sm whitespace-nowrap sm:h-10",
  md: "h-11 px-5 text-sm",
  auth: "h-10 px-4 text-[13px]",
  lg: "h-12 px-6 text-base",
};

export const Button = forwardRef(
  (
    {
      as: Component = "button",
      variant = "primary",
      size = "md",
      loading = false,
      disabled = false,
      className,
      children,
      ...props
    },
    ref,
  ) => {
    return (
      <Component
        ref={ref}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        className={clsx(
          "inline-flex items-center justify-center gap-2 font-semibold tracking-tight",
          "transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed",
          size === "auth" ? "rounded-md shadow-none" : "rounded-xl",
          VARIANTS[variant],
          SIZES[size],
          className,
        )}
        {...props}
      >
        {loading && <Spinner size={16} />}
        {children}
      </Component>
    );
  },
);

Button.displayName = "Button";
