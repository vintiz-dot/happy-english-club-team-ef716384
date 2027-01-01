import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";

export default {
  darkMode: ["class"],
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        // Premium hover theme colors
        royalGreen: {
          DEFAULT: "hsl(152, 69%, 31%)",
          light: "hsl(152, 55%, 45%)",
        },
        warmGray: {
          DEFAULT: "hsl(30, 10%, 94%)",
          dark: "hsl(30, 5%, 20%)",
        },
        leaderboard: {
          bg: "hsl(var(--leaderboard-bg))",
          text: "hsl(var(--leaderboard-text))",
          glass: "hsl(var(--leaderboard-glass))",
          glassBorder: "hsl(var(--leaderboard-glass-border))",
          gradientStart: "hsl(var(--leaderboard-gradient-start))",
          gradientEnd: "hsl(var(--leaderboard-gradient-end))",
        },
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
          glass: "hsla(var(--primary-glass))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
          glass: "hsla(var(--secondary-glass))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
          glass: "hsla(var(--destructive-glass))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
          glass: "hsla(var(--muted-glass))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
          glass: "hsla(var(--accent-glass))",
        },
        success: {
          DEFAULT: "hsl(var(--success))",
          foreground: "hsl(var(--success-foreground))",
          glass: "hsla(var(--success-glass))",
        },
        warning: {
          DEFAULT: "hsl(var(--warning))",
          foreground: "hsl(var(--warning-foreground))",
          glass: "hsla(var(--warning-glass))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
          glass: "hsla(var(--popover-glass))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
          glass: "hsla(var(--card-glass))",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
          glass: "hsla(var(--sidebar-glass))",
        },
        // "Ivory" design system (docs/DESIGN_SYSTEM.md). The variables exist
        // only inside [data-hec-theme="ivory"]; use these names only there.
        hec: {
          paper: "hsl(var(--hec-paper) / <alpha-value>)",
          surface: "hsl(var(--hec-surface) / <alpha-value>)",
          raised: "hsl(var(--hec-raised) / <alpha-value>)",
          sunken: "hsl(var(--hec-sunken) / <alpha-value>)",
          honey: "hsl(var(--hec-honey) / <alpha-value>)",
          ink: {
            DEFAULT: "hsl(var(--hec-ink) / <alpha-value>)",
            soft: "hsl(var(--hec-ink-soft) / <alpha-value>)",
            faint: "hsl(var(--hec-ink-faint) / <alpha-value>)",
          },
          line: {
            DEFAULT: "hsl(var(--hec-line) / <alpha-value>)",
            strong: "hsl(var(--hec-line-strong) / <alpha-value>)",
          },
          brass: {
            DEFAULT: "hsl(var(--hec-brass) / <alpha-value>)",
            fill: "hsl(var(--hec-brass-fill) / <alpha-value>)",
          },
          "on-brass": "hsl(var(--hec-on-brass) / <alpha-value>)",
          gold: "hsl(var(--hec-gold) / <alpha-value>)",
          action: "hsl(var(--hec-action) / <alpha-value>)",
          "on-action": "hsl(var(--hec-on-action) / <alpha-value>)",
          leaf: {
            DEFAULT: "hsl(var(--hec-leaf) / <alpha-value>)",
            tint: "hsl(var(--hec-leaf-tint) / <alpha-value>)",
          },
          warn: {
            DEFAULT: "hsl(var(--hec-warn) / <alpha-value>)",
            tint: "hsl(var(--hec-warn-tint) / <alpha-value>)",
          },
          danger: {
            DEFAULT: "hsl(var(--hec-danger) / <alpha-value>)",
            fill: "hsl(var(--hec-danger-fill) / <alpha-value>)",
            tint: "hsl(var(--hec-danger-tint) / <alpha-value>)",
          },
          "on-danger": "hsl(var(--hec-on-danger) / <alpha-value>)",
          ring: "hsl(var(--hec-ring) / <alpha-value>)",
          logo: "hsl(var(--hec-logo) / <alpha-value>)",
          scrim: "hsl(var(--hec-scrim) / <alpha-value>)",
          // Project Aurelia: chart series and roles (fill-, stroke-, bg-, text-hec-chart-1 ...)
          "chart-1": "hsl(var(--hec-chart-1) / <alpha-value>)",
          "chart-2": "hsl(var(--hec-chart-2) / <alpha-value>)",
          "chart-3": "hsl(var(--hec-chart-3) / <alpha-value>)",
          "chart-4": "hsl(var(--hec-chart-4) / <alpha-value>)",
          "chart-5": "hsl(var(--hec-chart-5) / <alpha-value>)",
          "chart-grid": "hsl(var(--hec-chart-grid) / <alpha-value>)",
          "chart-axis": "hsl(var(--hec-chart-axis) / <alpha-value>)",
          "chart-track": "hsl(var(--hec-chart-track) / <alpha-value>)",
        },
      },
      fontFamily: {
        // System stacks, no web font. The fallback after the comma is what an
        // element outside the scope would get.
        display: ["var(--hec-font-display, ui-serif, serif)"],
        serif: ["var(--hec-font-display, ui-serif, serif)"],
      },
      fontSize: {
        "hec-display": ["var(--hec-text-display)", { lineHeight: "var(--hec-leading-display)", letterSpacing: "-0.026em" }],
        "hec-h1": ["var(--hec-text-h1)", { lineHeight: "var(--hec-leading-h1)", letterSpacing: "-0.02em" }],
        "hec-h2": ["var(--hec-text-h2)", { lineHeight: "var(--hec-leading-h2)", letterSpacing: "-0.014em" }],
        "hec-h3": ["var(--hec-text-h3)", { lineHeight: "var(--hec-leading-h3)" }],
        "hec-body": ["var(--hec-text-body)", { lineHeight: "var(--hec-leading-body)" }],
        "hec-small": ["var(--hec-text-small)", { lineHeight: "var(--hec-leading-small)" }],
        "hec-caption": ["var(--hec-text-caption)", { lineHeight: "var(--hec-leading-caption)" }],
        // Project Aurelia: hero (one per landing page) and figure (sans, tabular key numbers).
        "hec-hero": ["var(--hec-text-hero)", { lineHeight: "var(--hec-leading-hero)", letterSpacing: "-0.032em" }],
        "hec-figure": ["var(--hec-text-figure)", { lineHeight: "var(--hec-leading-figure)", letterSpacing: "-0.022em" }],
      },
      boxShadow: {
        "hec-1": "var(--hec-shadow-1)",
        "hec-2": "var(--hec-shadow-2)",
        "hec-3": "var(--hec-shadow-3)",
        "hec-action": "var(--hec-shadow-action)",
        "hec-brass": "var(--hec-shadow-brass)",
        "hec-leaf": "var(--hec-shadow-leaf)",
        "hec-danger": "var(--hec-shadow-danger)",
      },
      minHeight: {
        "hec-target": "var(--hec-target)",
      },
      minWidth: {
        "hec-target": "var(--hec-target)",
      },
      transitionDuration: {
        "hec-1": "var(--hec-dur-1)",
        "hec-2": "var(--hec-dur-2)",
        "hec-3": "var(--hec-dur-3)",
        "hec-4": "var(--hec-dur-4)",
        "hec-5": "var(--hec-dur-5)",
        // Project Aurelia semantic motion (contract s.3)
        "hec-press": "var(--hec-motion-press)",
        "hec-hover": "var(--hec-motion-hover)",
        "hec-menu": "var(--hec-motion-menu)",
        "hec-tab": "var(--hec-motion-tab)",
        "hec-overlay": "var(--hec-motion-overlay)",
        "hec-page": "var(--hec-motion-page)",
        "hec-data": "var(--hec-motion-data)",
        "hec-celebrate": "var(--hec-motion-celebrate)",
      },
      transitionTimingFunction: {
        hec: "var(--hec-ease)",
        "hec-in-out": "var(--hec-ease-in-out)",
        "hec-draw": "var(--hec-ease-draw)",
      },
      backdropBlur: {
        xs: "2px",
        sm: "8px",
        md: "12px",
        lg: "16px",
        xl: "20px",
        "2xl": "24px",
        "3xl": "32px",
      },
      backdropSaturate: {
        120: "1.2",
        140: "1.4",
        160: "1.6",
        180: "1.8",
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        "hec-sm": "var(--hec-radius-sm)",
        "hec-md": "var(--hec-radius-md)",
        "hec-lg": "var(--hec-radius-lg)",
      },
      keyframes: {
        "accordion-down": {
          from: {
            height: "0",
          },
          to: {
            height: "var(--radix-accordion-content-height)",
          },
        },
        "accordion-up": {
          from: {
            height: "var(--radix-accordion-content-height)",
          },
          to: {
            height: "0",
          },
        },
        // `scale` (the individual property), not `transform`: it composes with
        // the element's own transform, so a dialog centred with
        // translate(-50%,-50%) stays centred while it opens. With `transform`
        // here the keyframes replaced the centring for 0.4 s and every dialog
        // jumped on open (A4.6).
        "spring-in": {
          "0%": {
            scale: "0.95",
            opacity: "0",
          },
          "50%": {
            scale: "1.02",
          },
          "100%": {
            scale: "1",
            opacity: "1",
          },
        },
        "spring-out": {
          "0%": {
            scale: "1",
            opacity: "1",
          },
          "100%": {
            scale: "0.95",
            opacity: "0",
          },
        },
        // Ivory entrance (DESIGN_SYSTEM s.9): opacity and an 8 px rise, no overshoot.
        "hec-in": {
          "0%": { opacity: "0", translate: "0 8px" },
          "100%": { opacity: "1", translate: "0 0" },
        },
        "hec-out": {
          "0%": { opacity: "1", translate: "0 0" },
          "100%": { opacity: "0", translate: "0 8px" },
        },
        // Anchor-origin menu / popover spring morph (180ms, no layout thrash)
        "hec-menu-in": {
          "0%": { opacity: "0", scale: "0.95" },
          "100%": { opacity: "1", scale: "1" },
        },
        "hec-menu-out": {
          "0%": { opacity: "1", scale: "1" },
          "100%": { opacity: "0", scale: "0.97" },
        },
        // Crisp damped horizontal spring shake for validation errors (280ms)
        "hec-shake": {
          "0%, 100%": { translate: "0 0" },
          "16%": { translate: "-6px 0" },
          "34%": { translate: "5px 0" },
          "52%": { translate: "-3.5px 0" },
          "70%": { translate: "2px 0" },
          "86%": { translate: "-1px 0" },
        },
        "bounce-subtle": {
          "0%, 100%": {
            transform: "translateY(0)",
          },
          "50%": {
            transform: "translateY(-2px)",
          },
        },
        "float-gentle": {
          "0%, 100%": {
            transform: "translateY(0px)",
          },
          "50%": {
            transform: "translateY(-4px)",
          },
        },
        "shimmer": {
          "0%": {
            backgroundPosition: "-1000px 0",
          },
          "100%": {
            backgroundPosition: "1000px 0",
          },
        },
        "slide-up-fade": {
          "0%": {
            opacity: "0",
            transform: "translateY(10px)",
          },
          "100%": {
            opacity: "1",
            transform: "translateY(0)",
          },
        },
        "scale-bounce": {
          "0%, 100%": {
            transform: "scale(1)",
          },
          "50%": {
            transform: "scale(0.95)",
          },
        },
        "glow-pulse": {
          "0%, 100%": {
            boxShadow: "0 0 10px rgba(var(--primary), 0.3)",
          },
          "50%": {
            boxShadow: "0 0 20px rgba(var(--primary), 0.6)",
          },
        },
        "elastic": {
          "0%": {
            transform: "scale(1)",
          },
          "30%": {
            transform: "scale(1.05)",
          },
          "40%": {
            transform: "scale(0.98)",
          },
          "50%": {
            transform: "scale(1.02)",
          },
          "65%": {
            transform: "scale(0.99)",
          },
          "75%": {
            transform: "scale(1.01)",
          },
          "100%": {
            transform: "scale(1)",
          },
        },
        "shake": {
          "0%, 100%": {
            transform: "translateX(0)",
          },
          "10%, 30%, 50%, 70%, 90%": {
            transform: "translateX(-4px)",
          },
          "20%, 40%, 60%, 80%": {
            transform: "translateX(4px)",
          },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "spring-in": "spring-in 0.4s cubic-bezier(0.68, -0.55, 0.265, 1.55)",
        "spring-out": "spring-out 0.3s cubic-bezier(0.68, -0.55, 0.265, 1.55)",
        // C10 lead (R13-TEACHER N10): dialogs on the semantic overlay token (MOTION_SYSTEM: 280 ms), leaving faster.
        "hec-in": "hec-in var(--hec-motion-overlay, 280ms) var(--hec-ease, ease-out) both",
        "hec-out": "hec-out var(--hec-motion-menu, 180ms) var(--hec-ease, ease-out) both",
        "hec-menu-in": "hec-menu-in var(--hec-motion-menu, 180ms) cubic-bezier(0.22, 1.08, 0.36, 1) both",
        "hec-menu-out": "hec-menu-out var(--hec-motion-hover, 140ms) var(--hec-ease, ease-out) both",
        "hec-shake": "hec-shake var(--hec-motion-overlay, 280ms) var(--hec-ease, ease-out) both",
        "bounce-subtle": "bounce-subtle 0.6s ease-in-out",
        "float-gentle": "float-gentle 3s ease-in-out infinite",
        "shimmer": "shimmer 2s linear infinite",
        "slide-up-fade": "slide-up-fade 0.3s ease-out",
        "scale-bounce": "scale-bounce 0.15s ease-out",
        "glow-pulse": "glow-pulse 2s ease-in-out infinite",
        "elastic": "elastic 0.5s ease-out",
        "shake": "shake 0.4s ease-in-out",
      },
    },
  },
  plugins: [
    require("tailwindcss-animate"),
    // `young:` - the Grades 1-3 scale (DESIGN_SYSTEM s.4): data-hec-scale="young" on the element or an ancestor.
    plugin(({ addVariant }) => {
      addVariant("young", ['&[data-hec-scale="young"]', '[data-hec-scale="young"] &']);
    }),
    // Age bands (src/lib/ageBand.ts): data-hec-band on the element or an ancestor.
    // `young:` above is the SCALE (early and young together) and keeps that meaning.
    plugin(({ addVariant }) => {
      for (const band of ["early", "junior", "teen"]) {
        addVariant(band, [`&[data-hec-band="${band}"]`, `[data-hec-band="${band}"] &`]);
      }
    }),
  ],
} satisfies Config;
