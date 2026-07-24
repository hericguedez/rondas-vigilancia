import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { colors, radius, shadow } from '../theme';

export function Card({ children, style }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function PrimaryButton({ title, onPress, loading, disabled, icon, style }) {
  const off = disabled || loading;
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      style={[styles.primary, off && styles.off, style]}
      onPress={onPress}
      disabled={off}
    >
      {loading ? (
        <ActivityIndicator color="#fff" />
      ) : (
        <View style={styles.row}>
          {icon ? <Ionicons name={icon} size={18} color="#fff" /> : null}
          <Text style={styles.primaryText}>{title}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

export function GhostButton({ title, onPress, tone = 'muted', icon, style }) {
  const color = tone === 'danger' ? colors.danger : colors.textMuted;
  return (
    <TouchableOpacity activeOpacity={0.7} style={[styles.ghost, style]} onPress={onPress}>
      <View style={styles.row}>
        {icon ? <Ionicons name={icon} size={16} color={color} /> : null}
        <Text style={[styles.ghostText, { color }]}>{title}</Text>
      </View>
    </TouchableOpacity>
  );
}

export function Pill({ text, bg, fg, icon }) {
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      {icon ? <Ionicons name={icon} size={13} color={fg} style={{ marginRight: 4 }} /> : null}
      <Text style={[styles.pillText, { color: fg }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: radius.card, padding: 18, borderWidth: 1, borderColor: colors.border },
  primary: {
    backgroundColor: colors.primary, borderRadius: radius.btn, paddingVertical: 15,
    alignItems: 'center', justifyContent: 'center', ...shadow, shadowColor: colors.primary, shadowOpacity: 0.4,
  },
  off: { backgroundColor: colors.cardAlt, shadowOpacity: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '700', letterSpacing: 0.2 },
  ghost: { paddingVertical: 12, alignItems: 'center' },
  ghostText: { fontSize: 14, fontWeight: '600' },
  pill: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 11, paddingVertical: 5, borderRadius: radius.pill, alignSelf: 'flex-start' },
  pillText: { fontSize: 12, fontWeight: '700' },
});
