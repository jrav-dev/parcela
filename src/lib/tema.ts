"use client";

import { Card, createTheme, type MantineColorsTuple } from "@mantine/core";

const petroleo: MantineColorsTuple = [
  "#e8f6f7", "#d3e9eb", "#a5d2d6", "#74bac0", "#4da6ae",
  "#349aa3", "#23939d", "#127f89", "#00717a", "#00626b",
];
const teja: MantineColorsTuple = [
  "#fff0ea", "#fcdfd5", "#f3bdab", "#eb997d", "#e47a56",
  "#e0673e", "#df5c31", "#c64c23", "#b1421d", "#9b3615",
];

// Grises con un punto de petróleo para el modo oscuro.
const dark: MantineColorsTuple = [
  "#dce5e6", "#bccacb", "#a0b0b2", "#6b7d7f", "#3a494b",
  "#2f3c3e", "#1a2325", "#141c1d", "#101617", "#0b1011",
];

export const tema = createTheme({
  primaryColor: "petroleo",
  primaryShade: { light: 8, dark: 7 },
  autoContrast: true,
  colors: { petroleo, teja, dark },
  fontFamily: "var(--fuente), system-ui, sans-serif",
  headings: { fontFamily: "var(--fuente), system-ui, sans-serif", fontWeight: "650" },
  defaultRadius: "md",
  cursorType: "pointer",
  respectReducedMotion: true,
  components: {
    Card: Card.extend({ defaultProps: { padding: "lg", radius: "lg", withBorder: true } }),
  },
});
