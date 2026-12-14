import Link from "next/link";
import { H2, LegalPage } from "@/components/legal";
import { BRAND_NAME } from "@/lib/brand";

export const metadata = { title: "Términos y condiciones" };

export default function TerminosPage() {
  return (
    <LegalPage title="Términos y condiciones">
      <p>
        Estos términos regulan el uso de {BRAND_NAME}: el panel para negocios y las páginas donde los clientes reservan turnos. Al usar el
        servicio, aceptás estos términos y la <Link className="underline" href="/privacidad">política de privacidad</Link>.
      </p>

      <H2>1. Qué es {BRAND_NAME}</H2>
      <p>
        Una herramienta para que un negocio publique su agenda, reciba reservas, envíe recordatorios y, si quiere, cobre una seña con
        Mercado Pago. {BRAND_NAME} no presta los servicios que se reservan (cortes, tratamientos, etc.): esos los presta cada negocio, que es el único
        responsable de su calidad, precio y cumplimiento.
      </p>

      <H2>2. Para clientes que reservan</H2>
      <ul className="list-disc space-y-1 pl-5">
        <li>Los datos que cargás tienen que ser reales; el negocio los usa para contactarte por tu turno.</li>
        <li>Podés confirmar o cancelar desde el link que te llega, dentro del plazo que fija cada negocio.</li>
        <li>
          Señas: el pago se hace en Mercado Pago y va directo a la cuenta del negocio. Si el negocio cancela el turno, si cancelás dentro del
          plazo permitido, o si el pago llega después de que el horario se liberó, la seña se devuelve automáticamente al mismo medio de
          pago. Cualquier otro reclamo sobre la seña o el servicio es con el negocio.
        </li>
      </ul>

      <H2>3. Para negocios</H2>
      <ul className="list-disc space-y-1 pl-5">
        <li>Sos responsable de la información que publicás (servicios, precios, horarios) y de cumplir con lo que ofrecés.</li>
        <li>
          Sos responsable de los datos de tus clientes frente a ellos y debés usarlos solo para gestionar sus turnos. {BRAND_NAME} los trata
          por tu cuenta, según la política de privacidad.
        </li>
        <li>Cuidá el acceso a tu cuenta: entrás con un link que llega a tu email.</li>
        <li>
          Las señas se cobran en tu propia cuenta de Mercado Pago; los costos y condiciones de Mercado Pago son entre vos y Mercado Pago.
        </li>
      </ul>

      <H2>4. Prueba gratis, precio y baja</H2>
      <p>
        Los negocios pueden probar {BRAND_NAME} gratis durante el período indicado al registrarse. Después, el uso tiene el precio mensual
        informado en ese momento. Los cambios de precio se avisan con al menos 30 días de anticipación. Podés dar de baja tu cuenta cuando
        quieras; el servicio sigue activo hasta el final del período ya pagado.
      </p>

      <H2>5. Uso aceptable</H2>
      <p>
        No está permitido usar el servicio para reservas falsas, spam, suplantar a otras personas, intentar acceder a datos de otros o
        afectar el funcionamiento del sistema. Podemos suspender cuentas que lo hagan.
      </p>

      <H2>6. Disponibilidad y responsabilidad</H2>
      <p>
        Trabajamos para que el servicio funcione siempre, pero puede haber interrupciones o errores. Los recordatorios ayudan a reducir
        faltas, pero no garantizan que el cliente asista. En la medida que lo permita la ley, {BRAND_NAME} no responde por pérdidas
        indirectas o lucro cesante, y su responsabilidad total frente a un negocio se limita a lo que ese negocio pagó en los últimos 3
        meses. Nada de esto limita los derechos que te da la Ley 24.240 de Defensa del Consumidor.
      </p>

      <H2>7. Cambios y ley aplicable</H2>
      <p>
        Podemos actualizar estos términos; avisamos a los negocios por email los cambios importantes. Se aplica la ley de la República
        Argentina.
      </p>
    </LegalPage>
  );
}
