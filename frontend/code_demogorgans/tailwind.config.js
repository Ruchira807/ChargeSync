/** @type {import('tailwindcss').Config} */

// Every colour reads from the RGB-channel variables in src/styles/variables.css,
// so the palette is defined once and Tailwind opacity modifiers (e.g. bg-brand-cyan/10) still work.
const token = (name) => `rgb(var(--rgb-${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  // Classes assembled at runtime (e.g. `source-${kind}`) are invisible to Tailwind's scanner.
  safelist: [
    'source-measured',
    'source-simulated',
    'source-forecast',
    'source-stale',
    // ChargeSync state classes built at runtime (slot-${state}, dot-${state}, port-${state}, …)
    { pattern: /^(slot|dot|port|icon-chip)-(available|booked|unavailable|past|now|occupied|fault|warning|critical|booked|forest)$/ },
  ],
  theme: {
    // Mobile-first breakpoints (min-width). Keep in sync with src/styles/responsive.css.
    screens: {
      xs: '480px',
      sm: '640px',
      md: '768px',
      lg: '1024px',
      xl: '1280px',
      '2xl': '1536px',
    },
    extend: {
      colors: {
        canvas: token('canvas'), // #F4F8FB page background
        surface: token('surface'), // #FFFFFF cards and panels
        ink: {
          DEFAULT: token('ink'), // #172D49 primary text
          soft: token('ink-soft'),
          muted: token('ink-muted'),
        },
        line: {
          DEFAULT: token('line'),
          strong: token('line-strong'),
        },
        brand: {
          cyan: token('cyan'), // #16C5E5
          'cyan-tint': token('cyan-tint'),
          blue: token('blue'), // #2878F0
          'blue-strong': token('blue-strong'), // AA-contrast fill for buttons
          'blue-ink': token('blue-ink'), // AA-contrast text/link blue
          'blue-tint': token('blue-tint'),
          forest: token('forest'), // #064E3B
        },
        booked: {
          DEFAULT: token('booked'),
          tint: token('booked-tint'),
        },
        success: {
          DEFAULT: token('success'), // #20B486
          ink: token('success-ink'),
          tint: token('success-tint'),
        },
        warning: {
          DEFAULT: token('warning'), // #F4A340
          ink: token('warning-ink'),
          tint: token('warning-tint'),
        },
        critical: {
          DEFAULT: token('critical'), // #EF5364
          ink: token('critical-ink'),
          tint: token('critical-tint'),
        },
      },
      fontFamily: {
        sans: ['var(--font-sans)'],
        mono: ['var(--font-mono)'],
      },
      borderRadius: {
        sm: 'var(--radius-sm)',
        md: 'var(--radius-md)',
        lg: 'var(--radius-lg)',
        xl: 'var(--radius-xl)',
      },
      boxShadow: {
        card: 'var(--shadow-card)',
        raised: 'var(--shadow-raised)',
        overlay: 'var(--shadow-overlay)',
        glow: 'var(--glow-cyan)',
      },
      spacing: {
        sidebar: 'var(--sidebar-width)',
        topbar: 'var(--topbar-height)',
      },
      maxWidth: {
        page: 'var(--page-max-width)',
      },
      keyframes: {
        'charge-slide': {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(250%)' },
        },
        'fade-in': {
          from: { opacity: '0', transform: 'translateY(4px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'slide-in-left': {
          from: { transform: 'translateX(-100%)' },
          to: { transform: 'translateX(0)' },
        },
        'toast-in': {
          from: { opacity: '0', transform: 'translateY(-8px) scale(0.98)' },
          to: { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        'soft-pulse': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.45' },
        },
      },
      animation: {
        'charge-slide': 'charge-slide 1.4s ease-in-out infinite',
        'fade-in': 'fade-in 160ms ease-out both',
        'slide-in-left': 'slide-in-left 200ms cubic-bezier(0.2, 0, 0, 1) both',
        'toast-in': 'toast-in 220ms cubic-bezier(0.2, 0, 0, 1) both',
        'soft-pulse': 'soft-pulse 2s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};