/**
 * Libro de Reclamaciones (HU15):
 * - El nombre del padre, madre o apoderado solo se pide si el consumidor es menor de edad.
 * - El campo del documento se adapta al tipo elegido (el DNI solo acepta 8 dígitos).
 */
function iniciarApoderado() {
  const casilla = document.querySelector('[data-es-menor]');
  const bloque = document.querySelector('[data-apoderado]');
  if (!casilla || !bloque) {
    return;
  }
  const campo = bloque.querySelector('input');
  function actualizar() {
    bloque.hidden = !casilla.checked;
    // Un campo deshabilitado no se valida ni se envía.
    campo.disabled = !casilla.checked;
    campo.required = casilla.checked;
  }
  casilla.addEventListener('change', actualizar);
  actualizar();
}

function iniciarDocumento() {
  const tipo = document.querySelector('[data-tipo-documento]');
  const numero = document.querySelector('[data-numero-documento]');
  if (!tipo || !numero) {
    return;
  }
  function actualizar() {
    const esDni = tipo.value === 'DNI';
    numero.inputMode = esDni ? 'numeric' : 'text';
    numero.maxLength = esDni ? 8 : 12;
    numero.pattern = esDni ? '[0-9]{8}' : '[A-Za-z0-9]{6,12}';
    numero.dataset.mensajePatron = esDni
      ? 'El DNI tiene 8 dígitos.'
      : 'Usa solo letras y números (6 a 12 caracteres).';
  }
  tipo.addEventListener('change', actualizar);
  actualizar();
}

iniciarApoderado();
iniciarDocumento();
