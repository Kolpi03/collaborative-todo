/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Deep pine anchors the product: sidebar, primary actions, focus rings.
        pine: {
          50: '#EDF5F3',
          100: '#D3E7E2',
          200: '#A7CFC6',
          300: '#6FAEA2',
          400: '#3D8A7B',
          500: '#146B5E',
          600: '#0D5D56',
          700: '#0A4A44',
          800: '#083832',
          900: '#052622',
        },
        // Warm gold carries urgency and highlights without shouting red.
        gold: {
          50: '#FBF5E5',
          100: '#F5E6BE',
          200: '#EACF83',
          300: '#D9A521',
          400: '#B9871A',
          500: '#946A13',
        },
        paper: '#F4F6F5',
        ink: {
          DEFAULT: '#14201E',
          muted: '#5C6B68',
          faint: '#8A9793',
        },
        line: '#DFE5E3',
        danger: {
          50: '#FDF0EE',
          100: '#F8D8D2',
          500: '#C0442E',
          600: '#9E3524',
        },
      },
      fontFamily: {
        // Sora for headings, Inter for everything else.
        display: ['Sora', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      fontSize: {
        '2xs': ['0.6875rem', { lineHeight: '1rem' }],
      },
      boxShadow: {
        card: '0 1px 2px rgba(20, 32, 30, 0.05), 0 1px 3px rgba(20, 32, 30, 0.04)',
        raised: '0 4px 16px rgba(20, 32, 30, 0.10)',
        overlay: '0 16px 48px rgba(20, 32, 30, 0.18)',
      },
      borderRadius: {
        card: '10px',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'slide-up': {
          from: { opacity: '0', transform: 'translateY(6px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 150ms ease-out',
        'slide-up': 'slide-up 180ms ease-out',
      },
    },
  },
  plugins: [],
};
