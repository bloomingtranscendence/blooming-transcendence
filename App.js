// App.js (multi-theme, evolution, humorous reminders integrated)
// IMPORTANT: Place Lottie JSON files in assets/lottie/ as README instructs.

import React, { useEffect, useState, useRef } from 'react';
import { StyleSheet, View, Text, SafeAreaView, ScrollView, TouchableOpacity, TextInput, Alert, Modal, Switch, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import LottieView from 'lottie-react-native';
import * as Notifications from 'expo-notifications';
import * as FileSystem from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import { v4 as uuidv4 } from 'uuid';

import messages from './data/messages.json';
import evolutionSpec from './data/evolution.json';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowAlert: true, shouldPlaySound: false, shouldSetBadge: false })
});

const STORAGE_KEY = 'bloomingtranscendence_v1';

const DEFAULT_STATE = {
  firstRun: true,
  theme: 'zen',
  plantSkin: 'bonsai',
  points: 0,
  habits: [
    { id: 'sleep', label: 'In bed by 9:30pm / up 4:30am', done: false, reminderEnabled: false, reminderHour: 21, reminderMinute: 0, notificationId: null },
    { id: 'hydrate', label: '100 oz water', done: false, reminderEnabled: false, reminderHour: 20, reminderMinute: 0, notificationId: null },
    { id: 'move', label: '30+ minutes movement', done: false, reminderEnabled: false, reminderHour: 7, reminderMinute: 0, notificationId: null },
    { id: 'breath', label: '5 deep breaths + intention', done: false, reminderEnabled: false, reminderHour: 8, reminderMinute: 0, notificationId: null },
    { id: 'journal', label: 'Night journal: win/lesson/gratitude', done: false, reminderEnabled: false, reminderHour: 21, reminderMinute: 30, notificationId: null }
  ],
  top3: ['', '', ''],
  scores: { effort: 5, focus: 5, leadership: 5 },
  streak: 0,
  lastDate: null,
  history: [],
};

function pickRandomMessage(recentMessages) {
  const flat = [].concat(...Object.values(messages));
  const avoid = new Set(recentMessages || []);
  const candidates = flat.filter(m => !avoid.has(m));
  const pool = candidates.length ? candidates : flat;
  return pool[Math.floor(Math.random() * pool.length)];
}

async function scheduleWithMessage(habit) {
  if (habit.notificationId) {
    try { await Notifications.cancelScheduledNotificationAsync(habit.notificationId); } catch(e){}
  }
  if (!habit.reminderEnabled) return null;
  const trigger = new Date();
  trigger.setHours(habit.reminderHour);
  trigger.setMinutes(habit.reminderMinute);
  trigger.setSeconds(0);
  if (trigger.getTime() <= Date.now()) trigger.setDate(trigger.getDate() + 1);

  const recent = await AsyncStorage.getItem('recent_msg_list').then(r=>r?JSON.parse(r):[]);
  const msg = pickRandomMessage(recent);
  recent.push(msg);
  if (recent.length > 40) recent.shift();
  await AsyncStorage.setItem('recent_msg_list', JSON.stringify(recent));

  const schedulingOptions = { content: { title: 'Blooming Reminder 🌱', body: msg }, trigger };
  try {
    const id = await Notifications.scheduleNotificationAsync(schedulingOptions);
    return id;
  } catch (e) {
    console.warn('schedule fail', e);
    return null;
  }
}

export default function App() {
  const [state, setState] = useState(DEFAULT_STATE);
  const [loaded, setLoaded] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const lottieRef = useRef(null);

  const LOTTIE = {
    bonsai: { idle: require('./assets/lottie/plant_bonsai_idle.json'), grow: require('./assets/lottie/plant_bonsai_grow.json'), stress: require('./assets/lottie/plant_bonsai_stress.json') },
    oak: { idle: require('./assets/lottie/plant_oak_idle.json'), grow: require('./assets/lottie/plant_oak_grow.json'), stress: require('./assets/lottie/plant_oak_stress.json') },
    fantasy: { idle: require('./assets/lottie/plant_fantasy_idle.json'), grow: require('./assets/lottie/plant_fantasy_grow.json'), stress: require('./assets/lottie/plant_fantasy_stress.json') }
  };

  useEffect(()=>{(async()=>{try{const raw=await AsyncStorage.getItem(STORAGE_KEY); if(raw){setState(JSON.parse(raw)); setShowOnboarding(JSON.parse(raw).firstRun===true);} else setShowOnboarding(true);}catch(e){console.warn(e); setShowOnboarding(true);} finally{setLoaded(true);}})(); (async()=>{ if (Platform.OS!=='web'){ const {status} = await Notifications.requestPermissionsAsync(); if (status!=='granted') console.log('notifications denied');}})();},[]);

  useEffect(()=>{ if(!loaded) return; AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(e=>console.warn('save',e)); },[state,loaded]);

  function percentComplete(){ const total = state.habits.length; const done = state.habits.filter(h=>h.done).length; return Math.round((done/total)*100); }

  function getStageFromPoints(points){
    for(const s of evolutionSpec.stages) if(points>=s.min && points<=s.max) return s;
    return evolutionSpec.stages[evolutionSpec.stages.length-1];
  }

  async function toggleHabit(id){
    setState(prev=>{
      const newH = prev.habits.map(h=> h.id===id ? {...h, done: !h.done} : h);
      let pointsGain = 0;
      const toggled = newH.find(h=>h.id===id);
      if(toggled.done) pointsGain += evolutionSpec.points.per_habit_complete;
      const allDone = newH.every(h=>h.done);
      if(allDone) pointsGain += evolutionSpec.points.daily_all_complete_bonus;
      const streakBonus = prev.streak * evolutionSpec.points.streak_bonus_per_day;
      pointsGain += streakBonus;
      return {...prev, habits: newH, points: prev.points + pointsGain};
    });
  }

  async function rescheduleAll(updated){
    for(const h of updated) if(h.notificationId) try{ await Notifications.cancelScheduledNotificationAsync(h.notificationId);}catch(e){}
    const newH = [];
    for(const h of updated){
      let id = null;
      if(h.reminderEnabled) id = await scheduleWithMessage(h);
      newH.push({...h, notificationId: id});
    }
    setState(prev=>({...prev, habits: newH}));
  }

  async function toggleReminder(habitId){ const updated = state.habits.map(h=> h.id===habitId ? {...h, reminderEnabled: !h.reminderEnabled} : h); await rescheduleAll(updated); }

  async function setReminderTime(habitId,hour,minute){ const updated = state.habits.map(h=> h.id===habitId ? {...h, reminderHour:hour, reminderMinute:minute, reminderEnabled:true} : h); await rescheduleAll(updated); }

  async function exportJSON(){ try{ const content = JSON.stringify(state,null,2); const path = FileSystem.documentDirectory + 'blooming_backup.json'; await FileSystem.writeAsStringAsync(path, content); Alert.alert('Exported',`Saved to:${path}`);}catch(e){Alert.alert('Error',String(e));} }

  async function importJSON(){ try{ const res = await DocumentPicker.getDocumentAsync({type:'application/json'}); if(res.type==='success'){ const content = await FileSystem.readAsStringAsync(res.uri); setState(JSON.parse(content)); Alert.alert('Imported');}}catch(e){Alert.alert('Error',String(e));} }

  function finishOnboarding(){ setState(prev=>({...prev, firstRun:false})); setShowOnboarding(false); }

  function resetWeek(){ Alert.alert('Weekly Reset','Snapshot this week and clear daily habits?',[{text:'Cancel',style:'cancel'},{text:'OK',onPress:async()=>{ const today = new Date().toISOString().slice(0,10); const snapshot = {id:uuidv4(),date:today,habits:state.habits,top3:state.top3,scores:state.scores,points:state.points}; for(const h of state.habits) if(h.notificationId) try{ await Notifications.cancelScheduledNotificationAsync(h.notificationId);}catch(e){}; const cleared = state.habits.map(h=>({...h,done:false})); setState(prev=>({...prev, history:[snapshot,...prev.history].slice(0,52), habits:cleared})); }}]); }

  const plantAnim = (()=>{ const pct = percentComplete(); const skin = state.theme==='fantasy'? 'fantasy' : (state.plantSkin||'bonsai'); if(pct===100) return {source: LOTTIE[skin].grow, progress:1}; if(pct>=60) return {source: LOTTIE[skin].idle, progress:pct/100}; return {source: LOTTIE[skin].stress, progress:pct/100}; })();

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.title}>Blooming Transcendence</Text>
        <Text style={styles.subtitle}>Stage: {getStageFromPoints(state.points).name} • {percentComplete()}% today</Text>
      </View>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.plantWrap}>
          <LottieView ref={lottieRef} source={plantAnim.source} autoPlay={false} loop={false} progress={plantAnim.progress} style={styles.lottie} />
          <View style={styles.streakBox}><Text style={styles.streakText}>Streak: {state.streak}d • Points: {state.points}</Text></View>
        </View>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Top 3 Priorities</Text>
          {state.top3.map((t,i)=>(<TextInput key={i} style={styles.input} placeholder={`Top ${i+1}`} value={t} onChangeText={text=>setState(prev=>({...prev, top3: prev.top3.map((p,idx)=> idx===i?text:p)}))} />))}
        </View>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Habits</Text>
          {state.habits.map(h=>(
            <View key={h.id} style={styles.habitContainer}>
              <TouchableOpacity style={styles.habitRow} onPress={()=>toggleHabit(h.id)}>
                <View style={[styles.checkbox, h.done && styles.checkboxDone]} />
                <Text style={[styles.habitLabel, h.done && styles.habitDone]}>{h.label}</Text>
              </TouchableOpacity>
              <View style={styles.reminderRow}>
                <Text style={styles.reminderText}>Reminder</Text>
                <Switch value={h.reminderEnabled} onValueChange={()=>toggleReminder(h.id)} />
                <TouchableOpacity style={styles.reminderTime} onPress={()=>{ let next={hour:7,minute:0}; if(h.reminderHour===7) next={hour:21,minute:0}; else if(h.reminderHour===21) next={hour:22,minute:30}; setReminderTime(h.id,next.hour,next.minute); }}>
                  <Text style={styles.reminderTimeText}>{`${h.reminderHour}:${String(h.reminderMinute).padStart(2,'0')}`}</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
        <View style={styles.cardRow}>
          <TouchableOpacity style={styles.button} onPress={resetWeek}><Text style={styles.buttonText}>Weekly Reset</Text></TouchableOpacity>
          <TouchableOpacity style={styles.button} onPress={exportJSON}><Text style={styles.buttonText}>Export</Text></TouchableOpacity>
          <TouchableOpacity style={styles.button} onPress={importJSON}><Text style={styles.buttonText}>Import</Text></TouchableOpacity>
        </View>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>History (recent)</Text>
          {state.history.length===0 ? <Text style={styles.muted}>No history yet — do a Weekly Reset or wait for daily snapshots.</Text> : state.history.slice(0,6).map(h=>(<View key={h.id} style={styles.historyRow}><Text style={styles.historyDate}>{h.date}</Text><Text style={styles.historyText}>{h.top3.filter(Boolean).slice(0,2).join(' • ') || '—'}</Text></View>))}
        </View>
        <View style={{height:120}} />
      </ScrollView>
      <View style={styles.footer}><TouchableOpacity onPress={()=>setShowSettings(true)}><Text style={styles.footerText}>Settings • Themes • Reminders</Text></TouchableOpacity></View>
      <Modal visible={showSettings} animationType="slide"><SafeAreaView style={{flex:1}}><View style={{padding:16}}><Text style={{fontSize:20,fontWeight:'700'}}>Settings</Text><Text style={{marginTop:8}}>Choose theme</Text><View style={{flexDirection:'row',marginTop:8}}>{['zen','fantasy','modern'].map(skin=>(<TouchableOpacity key={skin} style={[styles.skinButton, state.theme===skin && styles.skinButtonActive]} onPress={()=>setState(prev=>({...prev,theme:skin}))}><Text style={{fontWeight:'700'}}>{skin}</Text></TouchableOpacity>))}</View><View style={{marginTop:16}}><Text style={{fontWeight:'700'}}>Reminders</Text><Text style={{marginTop:6}}>{'Toggle reminders for each habit and pick a time. Times cycle when tapping the time.'}</Text></View><View style={{marginTop:16}}><TouchableOpacity style={[styles.button,{alignSelf:'stretch'}]} onPress={()=>{ setShowSettings(false); }}><Text style={styles.buttonText}>Done</Text></TouchableOpacity></View></View></SafeAreaView></Modal>
      <Modal visible={showOnboarding} animationType="slide"><SafeAreaView style={{flex:1}}><View style={{padding:20}}><Text style={{fontSize:26,fontWeight:'800'}}>Welcome to Blooming Transcendence</Text><Text style={{marginTop:10,fontSize:16}}>Your habits grow a plant — levels evolve from seed to mature tree. Funny reminders keep it playful.</Text><View style={{marginTop:30}}><TouchableOpacity style={[styles.button,{alignSelf:'stretch'}]} onPress={finishOnboarding}><Text style={styles.buttonText}>Let’s get started</Text></TouchableOpacity></View></View></SafeAreaView></Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F6FBF8' },
  header: { padding: 16, borderBottomWidth: 0, backgroundColor: 'transparent' },
  title: { fontSize: 22, fontWeight: '700', color: '#1D3B2E' },
  subtitle: { fontSize: 13, color: '#3F6B57', marginTop: 4 },
  container: { padding: 16, paddingBottom: 160 },
  plantWrap: { alignItems: 'center', marginBottom: 12 },
  lottie: { width: 260, height: 260 },
  streakBox: { marginTop: 8, padding: 6, borderRadius: 8, backgroundColor: '#E8F6ED' },
  streakText: { color: '#2D6A4F', fontWeight: '600' },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 12, marginBottom: 12, shadowColor: '#000', shadowOpacity: 0.03, elevation: 2 },
  cardTitle: { fontSize: 16, fontWeight: '700', marginBottom: 8, color: '#123524' },
  input: { borderWidth: 1, borderColor: '#E6EFE6', padding: 10, borderRadius: 8, marginBottom: 8 },
  habitContainer: { marginBottom: 8 },
  habitRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 1, borderColor: '#CFE8D6', marginRight: 12 },
  checkboxDone: { backgroundColor: '#2D6A4F', borderColor: '#2D6A4F' },
  habitLabel: { fontSize: 15, color: '#244235' },
  habitDone: { textDecorationLine: 'line-through', color: '#98A89C' },
  reminderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  reminderText: { color: '#6B8F76', marginRight: 8 },
  reminderTime: { padding: 6, borderRadius: 6, backgroundColor: '#F2F7F3', marginLeft: 8 },
  reminderTimeText: { color: '#2D6A4F' },
  cardRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginBottom: 12 },
  button: { backgroundColor: '#2D6A4F', padding: 10, borderRadius: 10, flex: 1, marginHorizontal: 4 },
  buttonText: { color: '#fff', textAlign: 'center', fontWeight: '700' },
  muted: { color: '#7D8E80' },
  historyRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#F0F6F0' },
  historyDate: { color: '#6C8B74', fontSize: 12 },
  historyText: { color: '#2D4F3C' },
  footer: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: 10, backgroundColor: 'transparent' },
  footerText: { color: '#6C8B74', fontSize: 12, textAlign: 'center' },
  skinButton: { padding: 10, borderRadius: 8, backgroundColor: '#F3F7F2', marginRight: 8 },
  skinButtonActive: { backgroundColor: '#DFF0E4' }
});
