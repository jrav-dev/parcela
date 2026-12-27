/** Un terreno dividido en parcelas: cada trozo del dinero, para algo. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="4 4 52 52" aria-hidden style={{ flexShrink: 0 }}>
      <path d="M4 10Q4 4 10 4H33L26 34H4Z" fill="#00717a" />
      <path d="M36 4H50Q56 4 56 10V25L31.6 21Z" fill="#efb53a" />
      <path d="M31 24L56 28V50Q56 56 50 56H23.5Z" fill="#bf4a22" />
      <path d="M4 37H25.4L21 56H10Q4 56 4 50Z" fill="#8aa7ad" />
    </svg>
  );
}

export function Marca({ size = 28 }: { size?: number }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: size * 0.36, fontWeight: 700, fontSize: size * 0.86, letterSpacing: "-0.035em", lineHeight: 1 }}>
      <Logo size={size} />
      parcela
    </span>
  );
}
