/**
 * Ícono de la app para ImageResponse (solo estilos inline / flexbox): calendario con un check verde.
 * Dibujado con formas (no texto) para que se vea grueso en cualquier tamaño y no dependa del nombre de la marca.
 */
export function BrandMark({ size: s, rounded = true }: { size: number; rounded?: boolean }) {
  const stroke = Math.max(2, Math.round(s * 0.065));
  const calW = s * 0.58;
  const calH = s * 0.52;
  const ring = { width: stroke * 1.3, height: s * 0.13, background: "#ffffff", borderRadius: stroke };
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#111111",
        borderRadius: rounded ? s * 0.22 : 0,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: s * 0.04 }}>
        {/* Anillos */}
        <div style={{ display: "flex", width: calW * 0.62, justifyContent: "space-between", marginBottom: -s * 0.07, zIndex: 1 }}>
          <div style={ring} />
          <div style={ring} />
        </div>
        {/* Cuerpo del calendario */}
        <div
          style={{
            width: calW,
            height: calH,
            border: `${stroke}px solid #ffffff`,
            borderTopWidth: stroke * 2.4,
            borderRadius: s * 0.08,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {/* Check */}
          <div
            style={{
              width: calW * 0.42,
              height: calH * 0.22,
              borderLeft: `${stroke}px solid #22c55e`,
              borderBottom: `${stroke}px solid #22c55e`,
              transform: "rotate(-45deg)",
              marginTop: -calH * 0.08,
            }}
          />
        </div>
      </div>
    </div>
  );
}
