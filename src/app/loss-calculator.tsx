"use client";

import { useState } from "react";

const ars = (n: number) => "$" + Math.round(n).toLocaleString("es-AR");

/** Cuánto pierde por mes un negocio por los clientes que no vienen. */
export function LossCalculator() {
  const [noShows, setNoShows] = useState(4);
  const [price, setPrice] = useState(12000);
  const monthly = noShows * price * 4.3;

  return (
    <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-end">
      <div className="grid gap-5 sm:grid-cols-2">
        <label htmlFor="calc-faltas" className="block">
          <span className="block text-sm text-neutral-600">Clientes que faltan por semana</span>
          <input
            id="calc-faltas"
            type="number"
            inputMode="numeric"
            min={0}
            max={100}
            value={noShows}
            onChange={(e) => setNoShows(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
            className="mt-1 w-full border-0 border-b-2 border-neutral-900 bg-transparent py-2 text-3xl font-semibold tabular-nums outline-none focus:border-[#d6232f]"
          />
        </label>
        <label htmlFor="calc-precio" className="block">
          <span className="block text-sm text-neutral-600">Precio de un turno ($)</span>
          <input
            id="calc-precio"
            type="number"
            inputMode="numeric"
            min={0}
            step={500}
            value={price}
            onChange={(e) => setPrice(Math.max(0, Number(e.target.value) || 0))}
            className="mt-1 w-full border-0 border-b-2 border-neutral-900 bg-transparent py-2 text-3xl font-semibold tabular-nums outline-none focus:border-[#d6232f]"
          />
        </label>
      </div>
      <div>
        <p className="text-sm text-neutral-600">Lo que se pierde por mes, aproximadamente</p>
        <p className="font-display mt-1 text-5xl font-extrabold tabular-nums text-[#d6232f] sm:text-6xl" aria-live="polite">
          {ars(monthly)}
        </p>
      </div>
    </div>
  );
}
