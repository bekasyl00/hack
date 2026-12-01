export const scenario = {
  name: "Everyday",
  voice: import.meta.env.VITE_VOICE !== "off",
  map: import.meta.env.VITE_MAP !== "off",
  prompts: ["q1", "q2"] as const,
};
