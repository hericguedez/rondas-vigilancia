// Sistema de diseño — tema OSCURO, sobrio, profesional (seguridad / vigilancia).

export const colors = {
  primary: '#3E7BF5',
  primaryDark: '#2C5ED1',
  primarySoft: 'rgba(62,123,245,0.14)',

  success: '#15B877',
  successSoft: 'rgba(21,184,119,0.15)',
  warning: '#F5A524',
  warningSoft: 'rgba(245,165,36,0.15)',
  danger: '#F0483B',
  dangerSoft: 'rgba(240,72,59,0.15)',

  bg: '#0A0E16',
  bgElevated: '#0F141F',
  card: '#141A26',
  cardAlt: '#1B2331',
  input: '#1B2331',
  border: '#28313F',
  borderStrong: '#3A4557',

  text: '#E7EBF2',
  textMuted: '#939DB0',
  textFaint: '#5C6678',
};

export const radius = { card: 16, btn: 12, pill: 999, sm: 10 };

// Sombra sutil (en oscuro se apoya más en bordes que en sombra).
export const shadow = {
  shadowColor: '#000',
  shadowOpacity: 0.35,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 4 },
  elevation: 4,
};

// Estado de alerta -> colores + ícono (Ionicons) + etiqueta.
export function estadoTone(estado) {
  if (estado === 'verde') return { bg: colors.successSoft, fg: colors.success, icon: 'checkmark-circle', label: 'Todo OK' };
  if (estado === 'amarillo') return { bg: colors.warningSoft, fg: colors.warning, icon: 'alert-circle', label: 'Alerta' };
  if (estado === 'rojo') return { bg: colors.dangerSoft, fg: colors.danger, icon: 'warning', label: 'Alerta grave' };
  return { bg: colors.primarySoft, fg: colors.primary, icon: 'ellipse', label: '' };
}
