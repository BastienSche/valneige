// Valneige dans Expo : le jeu (compilé en un seul fichier par « npm run expo ») tourne dans une vue plein écran,
// l'application lui apporte les vibrations, une sauvegarde durable et la partie du Mac.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, Image, Platform, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useKeepAwake } from 'expo-keep-awake';
import * as Haptics from 'expo-haptics';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { WebView } from 'react-native-webview';
import GAME from './game';

const BASE = 'https://valneige.invalid/'; // adresse fictive et stable : le stockage du jeu y est rattaché
const SEEN = 'expo.transfert';
const IMPACT = { light: Haptics.ImpactFeedbackStyle.Light, medium: Haptics.ImpactFeedbackStyle.Medium, heavy: Haptics.ImpactFeedbackStyle.Heavy };
const NOTIF = { success: Haptics.NotificationFeedbackType.Success, warning: Haptics.NotificationFeedbackType.Warning, error: Haptics.NotificationFeedbackType.Error };
const sign = (code) => code.length + ':' + code.slice(-40);

async function readSaves() {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith('valneige.'));
    return Object.fromEntries((await AsyncStorage.multiGet(keys)).filter(([, v]) => v));
  } catch { return {}; }
}

/** partie que le Mac vient de déposer (Réglages → Continuer sur mon iPhone), si le jeu y tourne */
async function readTransfer() {
  const host = (Constants.expoConfig?.hostUri || Constants.expoGoConfig?.debuggerHost || '').replace(/:\d+$/, '');
  if (!host || /exp\.direct|\.dev$/.test(host)) return null;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 1500);
  try {
    const r = await fetch(`http://${host}:5173/__partie?k=expo`, { signal: stop.signal });
    const code = r.ok ? await r.text() : '';
    if (!/^VAL[12]\./.test(code) || (await AsyncStorage.getItem(SEEN)) === sign(code)) return null;
    return code;
  } catch { return null; } finally { clearTimeout(timer); }
}

async function buildPage() {
  const [saves, transfer] = await Promise.all([readSaves(), readTransfer()]);
  const json = JSON.stringify({ saves, transfer }).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return GAME.replace('<!--EXPO-->', () => `<script>window.__expo=${json}</script>`);
}

export default function App() {
  useKeepAwake();
  const web = useRef(null);
  const queue = useRef(Promise.resolve());
  const [page, setPage] = useState(null); // { n, html }
  const [ready, setReady] = useState(false);

  const load = useCallback(async () => {
    const html = await buildPage();
    setReady(false);
    setPage((p) => ({ n: (p?.n || 0) + 1, html }));
  }, []);
  useEffect(() => { load(); }, [load]);
  // au cas où le jeu ne préviendrait pas : on finit toujours par le montrer
  useEffect(() => {
    if (!page) return undefined;
    const t = setTimeout(() => setReady(true), 20000);
    return () => clearTimeout(t);
  }, [page]);

  useEffect(() => {
    const call = (js) => web.current?.injectJavaScript(`try{${js}}catch(e){};true;`);
    const a = AppState.addEventListener('change', (s) => call(`window.__expo.onState&&window.__expo.onState(${JSON.stringify(s)})`));
    const b = BackHandler.addEventListener('hardwareBackPress', () => { call('window.__expo.onBack&&window.__expo.onBack()'); return true; });
    return () => { a.remove(); b.remove(); };
  }, []);

  // un message à la fois : une sauvegarde est toujours écrite avant le rechargement qui la suit
  const handle = async (m) => {
    if (m.t === 'haptic') { if (IMPACT[m.k]) await Haptics.impactAsync(IMPACT[m.k]); else if (NOTIF[m.k]) await Haptics.notificationAsync(NOTIF[m.k]); }
    else if (m.t === 'set' && m.key?.startsWith('valneige.')) await AsyncStorage.setItem(m.key, m.json);
    else if (m.t === 'del' && m.key?.startsWith('valneige.')) await AsyncStorage.removeItem(m.key);
    else if (m.t === 'seen' && m.code) await AsyncStorage.setItem(SEEN, sign(m.code));
    else if (m.t === 'ready') setReady(true);
    else if (m.t === 'reload') await load();
    else if (m.t === 'exit') BackHandler.exitApp();
  };
  const onMessage = (e) => {
    let m;
    try { m = JSON.parse(e.nativeEvent.data); } catch { return; }
    if (m.t === 'haptic') { handle(m).catch(() => {}); return; }
    queue.current = queue.current.then(() => handle(m)).catch(() => {});
  };

  // le jeu se joue couché, même si la rotation du téléphone est verrouillée
  useEffect(() => {
    try {
      const so = require('expo-screen-orientation');
      so.lockAsync(so.OrientationLock.LANDSCAPE).catch(() => {});
    } catch { /* module absent : app.json suffit */ }
    if (Platform.OS !== 'android') return undefined;
    // Android : sans la barre de navigation, qui couvrirait un bord de l'écran couché
    const hide = () => { try { require('expo-navigation-bar').setVisibilityAsync('hidden').catch(() => {}); } catch { /* module absent */ } };
    hide();
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') hide(); });
    return () => sub.remove();
  }, []);

  return (
    <View style={styles.fill}>
      <StatusBar hidden />
      {page && (
        <WebView
          key={page.n}
          ref={web}
          source={{ html: page.html, baseUrl: BASE }}
          style={styles.fill}
          containerStyle={styles.fill}
          originWhitelist={['*']}
          onShouldStartLoadWithRequest={(r) => r.url === 'about:blank' || r.url.startsWith(BASE)}
          onMessage={onMessage}
          onContentProcessDidTerminate={load}
          onRenderProcessGone={load}
          domStorageEnabled
          javaScriptEnabled
          scrollEnabled={false}
          bounces={false}
          overScrollMode="never"
          contentInsetAdjustmentBehavior="never"
          automaticallyAdjustContentInsets={false}
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
          allowsBackForwardNavigationGestures={false}
          allowsLinkPreview={false}
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          hideKeyboardAccessoryView
          keyboardDisplayRequiresUserAction={false}
          setBuiltInZoomControls={false}
          setSupportMultipleWindows={false}
          textZoom={100}
          webviewDebuggingEnabled={__DEV__}
        />
      )}
      {!ready && (
        <View style={styles.wait} pointerEvents="none">
          <Image source={require('./assets/logo.png')} style={styles.icon} />
          <Text style={styles.title}>Valneige</Text>
          <ActivityIndicator size="large" color="#ffffff" />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#0f1c33' },
  wait: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#0f1c33', alignItems: 'center', justifyContent: 'center' },
  icon: { width: 112, height: 112, borderRadius: 26 },
  title: { color: '#ffffff', fontSize: 30, fontWeight: '800', marginTop: 16, marginBottom: 22 },
});
