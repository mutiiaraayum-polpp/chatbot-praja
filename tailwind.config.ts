import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        praja: {
          50: "#F6F7F2",
          100: "#EAECE0",
          200: "#D7DBC4",
          300: "#C3C8A6",
          400: "#AEB589",
          500: "#8F9768",
          600: "#6B744E",
          700: "#525A3B",
          800: "#3D442C",
          900: "#24291A",
        },
      },
      fontFamily: {
        sans: ["var(--font-plus-jakarta)", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
