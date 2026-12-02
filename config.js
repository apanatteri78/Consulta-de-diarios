/* =====================================================================
   CONFIGURACIÓN DEL SITIO · Consulta de periódicos · CENDOC
   Es el único archivo que hace falta tocar a mano. Guardalo y subilo a GitHub.
   ===================================================================== */
window.CONFIG = {
  // Arancel por unidad (1 mes en papel, 1 rollo de microfilm o 1 archivo digital)
  ARANCEL: 400,
  RESOLUCION: 'RR-2025-1005-E-UNC-REC',

  // Máximo de meses por solicitud (el servicio presta hasta 2 tomos por día)
  MAX_MESES: 2,

  // VÍNCULO PREFIJADO DEL GOOGLE FORM
  // 1) Abrí el formulario en modo edición > menú ⋮ > "Obtener vínculo prefijado".
  // 2) En la pregunta "TÍTULO DEL DIARIO, AÑO Y MES que solicita" escribí exactamente: PEDIDO
  // 3) Si el formulario tiene una pregunta de comentarios, podés escribir COSTO en ella (opcional).
  // 4) Tocá "Obtener vínculo", copialo y pegalo acá abajo entre las comillas.
  // Si lo dejás vacío, el botón abre el formulario común y el sitio le muestra al usuario el texto para pegar.
  FORM_PREFILL_URL: 'https://forms.gle/2PwoEbWgCGeegSHL9',
  FORM_URL: 'https://docs.google.com/forms/d/e/1FAIpQLSdS4njE9yWcQ-lrrFwvZXBNlwjRGOrNfMenOlz3twWwk1fRAw/viewform',

  // Datos de contacto y horarios
  EMAIL: 'cendoc@bmayor.unc.edu.ar',
  TELEFONO: '4331072',
  DIRECCION: 'Obispo Trejo 242, 1.º piso, Córdoba',
  HORARIO_PAPEL: 'lunes a viernes de 9.30 a 20 h',
  HORARIO_MICROFILM: 'lunes a viernes de 9 a 12 h, con turno',
  DIAS_DISPONIBLE: '48 horas hábiles'
};
