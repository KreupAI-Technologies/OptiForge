/** @type {import('tailwindcss').Config} */

/*
 * Design tokens. Pages keep using ordinary Tailwind class names; what those
 * names mean is decided here, so every screen follows one style.
 *
 *  - primary  the user's palette (Royal Sapphire, Arctic Ice, Teal Ocean),
 *             from CSS variables in src/app/globals.css.
 *  - steel    a quiet second accent, for categories that need telling apart.
 *  - green / amber / orange / red   meaning only: good, pending, late, failed.
 *  - gray     one cool neutral.
 *
 * The other Tailwind hue names (blue, indigo, purple, pink, ...) are aliases of
 * these, so no page can bring a colour of its own. Use `primary-*` in new code.
 */
const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];

const palette = Object.fromEntries(STEPS.map((s) => [s, `rgb(var(--p-${s}) / <alpha-value>)`]));

const scale = (...hex) => Object.fromEntries(STEPS.map((s, i) => [s, hex[i]]));

const gray = scale(
  '#f6f7f9', '#eef0f3', '#dfe3e9', '#c3cad4', '#8e98a8', '#667085',
  '#4c5668', '#3a4353', '#272e3b', '#1a202b', '#10141c',
);
const steel = scale(
  '#f2f4f8', '#e4e8f0', '#cdd4e2', '#a9b4ca', '#7f8dab', '#5f6e8e',
  '#4b5975', '#3e4a61', '#323c4f', '#28303f', '#1a1f2a',
);
const green = scale(
  '#eff7f2', '#dcefe3', '#bbdfc9', '#8dc7a4', '#58a679', '#378759',
  '#286d46', '#21583a', '#1c4630', '#173a28', '#0c2118',
);
const amber = scale(
  '#fdf8ec', '#f9edcc', '#f2da98', '#e8c15c', '#d9a431', '#bd851d',
  '#966415', '#784e14', '#5f3e14', '#4e3313', '#2d1c08',
);
const orange = scale(
  '#fdf4ee', '#fae5d6', '#f4c9ab', '#eaa577', '#dd7d45', '#c96128',
  '#a84b1c', '#883c1a', '#6d321a', '#5a2b18', '#31150b',
);
const red = scale(
  '#fcf3f2', '#f9e3e1', '#f3cac6', '#e8a39d', '#d8736b', '#c54f46',
  '#a93b33', '#8d2f29', '#742a25', '#612723', '#34110e',
);

module.exports = {
  darkMode: ["class"],
  content: [
    './src/**/*.{ts,tsx}',
  ],
  theme: {
    container: {
      center: true,
      padding: "1rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'Segoe UI', 'Arial', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'Consolas', 'monospace'],
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "rgb(var(--p-500) / <alpha-value>)",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          ...palette,
          DEFAULT: palette[600],
          foreground: "#ffffff",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        brand: {
          // A company's accent colour (IT Admin > Customization > Branding).
          accent: "rgb(var(--brand-accent, var(--p-400)) / <alpha-value>)",
        },
        steel,
        gray, slate: gray, zinc: gray, neutral: gray, stone: gray,
        blue: palette, indigo: palette, sky: palette, cyan: palette,
        purple: steel, violet: steel, fuchsia: steel, pink: steel,
        green, emerald: green, teal: green, lime: green,
        amber, yellow: amber,
        orange,
        red, rose: red,
      },
      borderRadius: {
        sm: "2px",
        DEFAULT: "4px",
        md: "4px",
        lg: "var(--radius)",
        xl: "var(--radius)",
        "2xl": "8px",
        "3xl": "8px",
      },
      boxShadow: {
        // Panels sit on borders; only things that float cast a shadow.
        sm: "none",
        DEFAULT: "none",
        md: "0 2px 6px rgb(16 20 28 / 0.08)",
        lg: "0 6px 16px rgb(16 20 28 / 0.12)",
        xl: "0 10px 28px rgb(16 20 28 / 0.16)",
        "2xl": "0 16px 40px rgb(16 20 28 / 0.20)",
        inner: "none",
      },
      keyframes: {
        "accordion-down": {
          from: { height: 0 },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: 0 },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
}
