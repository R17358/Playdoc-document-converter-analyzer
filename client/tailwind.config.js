/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#f7f5f0', card: '#fffdf9', ink: '#1c1b19', muted: '#6b675f', line: '#e4dfd3',
        accent: { DEFAULT: '#1f5f4a', dark: '#164536', soft: '#e4efe9' },
        warn: { DEFAULT: '#8a5a00', soft: '#fff3d6' }, danger: { DEFAULT: '#a12a2a', soft: '#fbe9e7' },
      },
      fontFamily: { sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Noto Sans', 'sans-serif'] },
      boxShadow: { card: '0 1px 0 rgba(28,27,25,.04), 0 1px 3px rgba(28,27,25,.06)' },
      keyframes: { slide: { '0%': { transform: 'translateX(-100%)' }, '100%': { transform: 'translateX(350%)' } } },
      animation: { slide: 'slide 1.4s ease-in-out infinite' },
    },
  },
  plugins: [],
};
