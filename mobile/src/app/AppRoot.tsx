import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { ChatScreen } from '../modules/chat/presentation/ChatScreen';
import { SettingsScreen } from '../modules/settings/presentation/SettingsScreen';
import { TasksScreen } from '../modules/tasks/presentation/TasksScreen';
import { colors } from '../shared/theme/theme';
import { ContainerProvider } from './di/ContainerContext';
import { TabBar } from './navigation/TabBar';
import type { TabId } from './navigation/tabs';

export function AppRoot() {
  const [tab, setTab] = useState<TabId>('chat');

  return (
    <SafeAreaProvider>
      <ContainerProvider>
        <StatusBar style="light" />
        <SafeAreaView style={styles.root} edges={['top', 'left', 'right']}>
          {/* Screens stay mounted so drafts and scroll positions survive tab switches. */}
          <View style={[styles.page, tab !== 'chat' && styles.hidden]}>
            <ChatScreen isActive={tab === 'chat'} onOpenSettings={() => setTab('settings')} />
          </View>
          <View style={[styles.page, tab !== 'tasks' && styles.hidden]}>
            <TasksScreen />
          </View>
          <View style={[styles.page, tab !== 'settings' && styles.hidden]}>
            <SettingsScreen />
          </View>
          <TabBar active={tab} onChange={setTab} />
        </SafeAreaView>
      </ContainerProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  page: { flex: 1 },
  hidden: { display: 'none' },
});
