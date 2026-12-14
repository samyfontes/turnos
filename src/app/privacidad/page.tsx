import { H2, LegalPage } from "@/components/legal";
import { BRAND_NAME, CONTACT_EMAIL } from "@/lib/brand";

export const metadata = { title: "Política de privacidad" };

export default function PrivacidadPage() {
  const contacto = CONTACT_EMAIL || "el email de contacto de la app";
  return (
    <LegalPage title="Política de privacidad">
      <p>
        {BRAND_NAME} es una herramienta para que negocios (por ejemplo, barberías y centros de estética) administren su agenda y sus clientes reserven turnos
        online. Esta política explica qué datos personales tratamos, para qué y qué derechos tenés, conforme a la Ley 25.326 de
        Protección de los Datos Personales de la República Argentina.
      </p>

      <H2>Quién es responsable de cada dato</H2>
      <p>
        <strong>Datos de los negocios</strong> (dueños y profesionales que usan el panel): {BRAND_NAME} es responsable de su tratamiento.
      </p>
      <p>
        <strong>Datos de los clientes que reservan un turno</strong>: el responsable es el <strong>negocio</strong> donde reservás.{" "}
        {BRAND_NAME} los trata por cuenta del negocio, solo para prestarle el servicio (como &quot;encargado del tratamiento&quot;), y no
        los usa para fines propios ni los comparte con otros negocios.
      </p>

      <H2>Qué datos tratamos</H2>
      <ul className="list-disc space-y-1 pl-5">
        <li>Clientes: nombre, celular, email, y los turnos que reservás (servicio, profesional, fecha y hora, estado, notas del negocio).</li>
        <li>Negocios: nombre, email de acceso, nombre del negocio, dirección, WhatsApp, Instagram, logo, servicios, precios, horarios y profesionales.</li>
        <li>Pagos de seña: el identificador y el estado del pago que nos informa Mercado Pago. <strong>No vemos ni guardamos datos de tarjetas</strong>: el pago se hace en Mercado Pago.</li>
        <li>Datos técnicos mínimos: dirección IP y navegador, para la seguridad del servicio (por ejemplo, limitar intentos abusivos) y para mantener tu sesión iniciada.</li>
      </ul>

      <H2>Para qué los usamos</H2>
      <ul className="list-disc space-y-1 pl-5">
        <li>Registrar tu turno y mostrárselo al negocio.</li>
        <li>Enviarte la confirmación, recordatorios y avisos sobre ese turno (por email y, si el negocio lo hace, por WhatsApp).</li>
        <li>Cobrar y, cuando corresponda, devolver la seña a través de Mercado Pago.</li>
        <li>Permitir que el negocio inicie sesión y administre su agenda.</li>
        <li>Proteger el servicio contra abusos y resolver problemas técnicos.</li>
      </ul>
      <p>No vendemos datos personales ni los usamos para publicidad.</p>

      <H2>Con quién se comparten</H2>
      <p>Solo con proveedores necesarios para que el servicio funcione, que los tratan por nuestra cuenta:</p>
      <ul className="list-disc space-y-1 pl-5">
        <li>Alojamiento y base de datos (servidores en San Pablo, Brasil).</li>
        <li>Envío de emails.</li>
        <li>Mercado Pago, para el cobro de señas (con su propia política de privacidad).</li>
      </ul>
      <p>
        Algunos de estos proveedores están fuera de Argentina; exigimos que apliquen medidas de seguridad adecuadas. También podemos
        revelar datos si una autoridad competente lo exige por ley.
      </p>

      <H2>Cuánto tiempo los guardamos</H2>
      <p>
        Mientras el negocio use {BRAND_NAME}. Si un negocio da de baja su cuenta, eliminamos sus datos y los de sus clientes dentro de los
        90 días, salvo lo que debamos conservar por obligación legal.
      </p>

      <H2>Cookies</H2>
      <p>Usamos solo cookies necesarias para mantener la sesión iniciada en el panel. No usamos cookies de publicidad ni de seguimiento.</p>

      <H2>Tus derechos</H2>
      <p>
        Podés pedir acceso, rectificación, actualización o supresión de tus datos. Si sos cliente de un negocio, podés pedírselo al negocio
        o escribirnos a {contacto} y lo gestionamos con él. Respondemos dentro de los plazos de la Ley 25.326 (10 días corridos para acceso,
        5 días hábiles para rectificación o supresión).
      </p>
      <p className="text-sm text-neutral-600">
        La Agencia de Acceso a la Información Pública, en su carácter de Órgano de Control de la Ley 25.326, tiene la atribución de atender
        las denuncias y reclamos que interpongan quienes resulten afectados en sus derechos por incumplimiento de las normas vigentes en
        materia de protección de datos personales.
      </p>

      <H2>Seguridad</H2>
      <p>
        Usamos conexiones cifradas (HTTPS), acceso con link de un solo uso, credenciales de Mercado Pago cifradas y límites contra intentos
        abusivos. Ningún sistema es 100% seguro; si detectamos un incidente que te afecte, te vamos a avisar.
      </p>

      <H2>Cambios</H2>
      <p>Si cambiamos esta política, actualizamos la fecha de arriba y, si el cambio es importante, avisamos a los negocios por email.</p>
    </LegalPage>
  );
}
