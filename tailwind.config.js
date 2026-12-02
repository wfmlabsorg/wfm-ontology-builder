/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: { sans: ["IBM Plex Sans", "ui-sans-serif", "system-ui", "sans-serif"], mono: ["IBM Plex Mono", "ui-monospace", "monospace"] },
      colors: { navy: "#2C3E50", brand: "#3498DB", danger: "#E74C3C", ok: "#27AE60", warn: "#F39C12", mist: "#ECF0F1" },
    },
  },
  plugins: [],
};
