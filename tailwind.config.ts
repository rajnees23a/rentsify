import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#fff4ed",
          100: "#ffe4d3",
          200: "#ffc59e",
          300: "#ff9d5c",
          400: "#ff7a33",
          500: "#fa5a15",
          600: "#e6430a",
          700: "#bf350c",
          800: "#992c10",
          900: "#7c2710",
        },
        ink: {
          50: "#f5f6f8",
          100: "#e7e9ee",
          200: "#c9ccd6",
          300: "#9a9fae",
          400: "#6b7080",
          500: "#454a58",
          600: "#2f3340",
          700: "#22252f",
          800: "#191b23",
          900: "#101117",
          950: "#0a0b0f",
        },
        // Warm homepage backdrop -- alternated with white to create section
        // rhythm without hard borders, per the homepage design reference.
        cream: {
          DEFAULT: "#FBF3E9",
          50: "#FEFBF8",
          100: "#FBF3E9",
          200: "#F6E8D6",
        },
      },
      borderRadius: {
        xl: "0.875rem",
        "2xl": "1.25rem",
        "3xl": "1.75rem",
      },
      fontFamily: {
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        hand: ["var(--font-hand)", "cursive"],
      },
    },
  },
  plugins: [],
};
export default config;
