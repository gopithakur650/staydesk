export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#080808',
        surface: '#101010',
        elevated: '#161616',
        border: '#282828',
        'border-subtle': '#1c1c1c',
        ink: '#F4F4F4',
        'ink-secondary': '#A0A0A0',
        'ink-muted': '#757575',
        accent: '#34d399',
        'accent-dim': '#0f2f25',
        warn: '#d97706',
        danger: '#e05252',
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
