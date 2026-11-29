/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      // The Plotwire theme (app/globals.css, --pw-...), for screens written in
      // Tailwind: e.g. bg-pw-surface, text-pw-ink, ring-pw-line, font-pw-head.
      // They follow dark mode by themselves (the variables change under
      // html.dark), so no dark: twin is needed.
      colors: {
        pw: {
          ink: "var(--pw-ink)",
          "ink-2": "var(--pw-ink-2)",
          muted: "var(--pw-muted)",
          "muted-2": "var(--pw-muted-2)",
          navy: "var(--pw-navy)",
          brand: "var(--pw-brand)",
          teal: "var(--pw-teal)",
          paper: "var(--pw-paper)",
          surface: "var(--pw-surface)",
          line: "var(--pw-line)",
          "line-2": "var(--pw-line-2)",
          "teal-soft": "var(--pw-teal-soft)",
          action: "var(--action)",
          "action-hover": "var(--action-hover)",
          "action-ink": "var(--action-ink)",
        },
      },
      fontFamily: {
        pw: ["var(--font-inter)", "system-ui", "sans-serif"],
        "pw-head": ["var(--font-space-grotesk)", "system-ui", "sans-serif"],
        "pw-mono": ["var(--font-jetbrains-mono)", "monospace"],
      },
    },
  },
  plugins: [],
};
