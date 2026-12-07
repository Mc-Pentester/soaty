export default [
  { ignores: [".next/**", "node_modules/**", "coverage/**"] },
  {
    files: ["**/*.{js,mjs,ts,tsx}"],
    rules: {
      "no-debugger": "error",
      "no-duplicate-imports": "error",
      "no-unreachable": "error",
    },
  },
];
