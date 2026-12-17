import React, { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Activity, Bell, KeyRound, LogOut, Pencil, ScanLine } from 'lucide-react-native';
import { useAuthStore } from '../store/authStore';
import { AppText } from '../components/AppText';
import { Card } from '../components/Card';
import { ListGroup, ListItem } from '../components/ListItem';
import { Screen, SectionLabel } from '../components/Screen';
import { colors, fonts, spacing } from '../theme';
import { humanize, initials } from '../lib/format';
import { useCampusStore } from '../store/campusStore';
import { Field } from '../components/Field';
import { Button } from '../components/Button';
import { getErrorMessage } from '../lib/format';

const icon = (Icon: typeof Bell) => <Icon size={18} color={colors.ink} strokeWidth={1.75} />;

export const ProfileScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { user, logout } = useAuthStore();
  const updateProfile = useAuthStore(state => state.updateProfile);
  const unread = useCampusStore(state => state.unreadNotifications);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [saving, setSaving] = useState(false);

  const confirmLogout = () =>
    Alert.alert('Sign out?', 'You’ll need your campus email and password to sign back in.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: logout },
    ]);

  const saveProfile = async () => {
    if (name.trim().length < 2) {
      Alert.alert('Name is too short', 'Enter at least two characters for your name.');
      return;
    }
    setSaving(true);
    try {
      await updateProfile({ name: name.trim(), phone: phone.trim() });
      setEditing(false);
    } catch (error) {
      Alert.alert('Could not save profile', getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen topInset title="Profile">
      <Card style={styles.idCard}>
        <View style={styles.idTop}>
          <View style={styles.avatar}>
            <AppText style={styles.avatarText}>{initials(user?.name)}</AppText>
          </View>
          <View style={styles.flex}>
            <AppText variant="heading">{user?.name ?? 'Campus member'}</AppText>
            <AppText variant="caption" tone="ink3">
              {user?.role ? humanize(user.role) : ''}
            </AppText>
          </View>
          <Button
            title="Edit"
            variant="secondary"
            onPress={() => {
              setName(user?.name ?? '');
              setPhone(user?.phone ?? '');
              setEditing(value => !value);
            }}
            icon={<Pencil size={15} color={colors.ink} />}
          />
        </View>
        {editing ? (
          <View style={styles.editForm}>
            <Field label="Name" value={name} onChangeText={setName} autoCapitalize="words" />
            <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
            <View style={styles.editActions}>
              <Button title="Cancel" variant="secondary" onPress={() => setEditing(false)} />
              <Button title="Save changes" onPress={saveProfile} isLoading={saving} />
            </View>
          </View>
        ) : (
          <View style={styles.idDetails}>
            <Detail label="Email" value={user?.email ?? '—'} />
            <Detail label="Phone" value={user?.phone || 'Not added'} />
          </View>
        )}
      </Card>

      {(user?.role === 'CAFETERIA_STAFF' || user?.role === 'ADMIN') && (
        <>
          <SectionLabel>Counter</SectionLabel>
          <ListGroup>
            <ListItem
              icon={icon(ScanLine)}
              title="Hand over food"
              subtitle="Scan a customer’s QR code"
              onPress={() => navigation.navigate('Handover')}
              last
            />
          </ListGroup>
        </>
      )}

      <SectionLabel>Activity</SectionLabel>
      <ListGroup>
        <ListItem
          icon={icon(Bell)}
          title="Notifications"
          subtitle={unread > 0 ? `${unread} unread` : 'Order updates'}
          onPress={() => navigation.navigate('Notifications')}
        />
        <ListItem
          icon={icon(Activity)}
          title="All activity"
          subtitle="Your account and order timeline"
          onPress={() => navigation.navigate('History')}
          last
        />
      </ListGroup>

      <SectionLabel>Security</SectionLabel>
      <ListGroup>
        <ListItem
          icon={icon(KeyRound)}
          title="Signed-in devices"
          subtitle="Review and sign out other sessions"
          onPress={() => navigation.navigate('Sessions')}
          last
        />
      </ListGroup>

      <View style={styles.signOut}>
        <ListGroup>
          <ListItem
            icon={<LogOut size={18} color={colors.critical} strokeWidth={1.75} />}
            title="Sign out"
            onPress={confirmLogout}
            trailing={<View />}
            last
          />
        </ListGroup>
      </View>
    </Screen>
  );
};

const Detail: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <View style={styles.detail}>
    <AppText variant="caption" tone="ink3">
      {label}
    </AppText>
    <AppText variant="callout" numberOfLines={1}>
      {value}
    </AppText>
  </View>
);

const styles = StyleSheet.create({
  flex: { flex: 1 },
  idCard: { padding: spacing.xl },
  idTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  editForm: { marginTop: spacing.xl, gap: spacing.md },
  editActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: fonts.serif, fontSize: 24, lineHeight: 28, color: colors.canvas },
  idDetails: {
    marginTop: spacing.xl,
    paddingTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.lineStrong,
    gap: spacing.md,
  },
  detail: { gap: 2 },
  signOut: { marginTop: spacing.xxxl },
});
